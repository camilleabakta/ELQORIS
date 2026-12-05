from fastapi.testclient import TestClient

from app.core.config import get_settings


def test_t08_end_to_end_flow_audit_and_openapi(
    client: TestClient,
    admin_headers: dict,
    analyst_headers: dict,
) -> None:
    settings = get_settings()

    # 1. Vérifier que le schéma OpenAPI et les référentiels /meta sont exposés pour Personne 2
    openapi_resp = client.get("/openapi.json")
    assert openapi_resp.status_code == 200
    schema = openapi_resp.json()
    assert "/api/v1/alerts" in schema["paths"]
    assert "/api/v1/incidents" in schema["paths"]
    assert "/api/v1/approvals/{approval_id}/approve" in schema["paths"]

    meta_resp = client.get("/api/v1/meta")
    assert meta_resp.status_code == 200
    assert meta_resp.json()["incident_statuses"] == [
        "nouveau",
        "qualifié",
        "en attente d'approbation",
        "en cours",
        "résolu",
        "clos",
    ]

    # 2. Créer une politique sensible (admin)
    policy_res = client.post(
        "/api/v1/policies",
        headers=admin_headers,
        json={
            "name": "Réponse critique Ransomware",
            "match_source": "suricata",
            "match_event_type": "ransomware_smb_spread",
            "min_criticite": "haute",
            "action_type": "isolate_subnet",
            "shuffle_workflow_id": "wf-isolate-smb",
            "risk_level": "critique",
            "requires_approval": True,
        },
    )
    assert policy_res.status_code == 201

    # 3. Ingestion de l'alerte par la sonde (sans acteur humain)
    ingest_res = client.post(
        "/api/v1/alerts",
        headers={"X-Ingest-Key": settings.INGEST_API_KEY},
        json={
            "source": "suricata",
            "horodatage": "2026-12-05T15:00:00Z",
            "ressource_concernee": "fileserver-01",
            "type_evenement": "ransomware_smb_spread",
            "criticite": "critique",
            "donnees_brutes": {"src_ip": "10.20.30.40", "smb_shares": 14},
        },
    )
    assert ingest_res.status_code == 201
    incident_id = ingest_res.json()["incident_id"]
    assert ingest_res.json()["incident_status"] == "en attente d'approbation"

    # 4. Approbation par l'admin -> déclenche Shuffle
    approvals = client.get("/api/v1/approvals?status_filter=en_attente", headers=admin_headers).json()
    assert len(approvals) == 1
    approval_id = approvals[0]["id"]

    approve_res = client.post(
        f"/api/v1/approvals/{approval_id}/approve",
        headers=admin_headers,
        json={"comment": "Confinement urgent validé."},
    )
    assert approve_res.status_code == 200
    execution_id = approve_res.json()["shuffle_execution_id"]

    # 5. Callback Shuffle + vérification d'effet par l'analyste + clôture
    cb_res = client.post(
        "/api/v1/shuffle/callback",
        headers={"X-Shuffle-Secret": settings.SHUFFLE_WEBHOOK_SECRET},
        json={"execution_id": execution_id, "status": "succes", "result_payload": {"isolated": True}},
    )
    assert cb_res.status_code == 200

    ver_res = client.post(
        f"/api/v1/shuffle/executions/{execution_id}/verify",
        headers=analyst_headers,
        json={"passed": True, "details": "Port SMB bloqué et hôte isolé confirmé."},
    )
    assert ver_res.status_code == 200

    close_res = client.patch(
        f"/api/v1/incidents/{incident_id}",
        headers=analyst_headers,
        json={"status": "clos", "comment": "Clôture post-vérification T08."},
    )
    assert close_res.status_code == 200
    assert close_res.json()["status"] == "clos"

    # 6. Vérifier que la table d'audit (B9) trace toute la chaîne
    audit_res = client.get("/api/v1/audit?limit=100", headers=admin_headers)
    assert audit_res.status_code == 200
    actions = {entry["action"] for entry in audit_res.json()["items"]}
    expected_actions = {
        "auth.login",
        "policy.created",
        "alert.ingested",
        "incident.created_by_correlation",
        "policy.approval_requested",
        "approval.approve",
        "shuffle.trigger",
        "shuffle.callback",
        "shuffle.verify_effect",
        "incident.updated",
    }
    assert expected_actions.issubset(actions)
