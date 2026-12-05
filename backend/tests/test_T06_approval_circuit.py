from fastapi.testclient import TestClient


def test_t06_approval_circuit_approve_and_reject(
    client: TestClient,
    admin_headers: dict,
    analyst_headers: dict,
) -> None:
    # Créer une politique nécessitant approbation
    client.post(
        "/api/v1/policies",
        headers=admin_headers,
        json={
            "name": "Quarantaine compte AD",
            "match_event_type": "privilege_escalation",
            "min_criticite": "haute",
            "action_type": "disable_ad_account",
            "shuffle_workflow_id": "wf-disable-ad",
            "risk_level": "eleve",
            "requires_approval": True,
        },
    )

    # L'analyste ingère 2 incidents distincts
    r1 = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "wazuh",
            "horodatage": "2026-12-05T13:00:00Z",
            "ressource_concernee": "dc-01",
            "type_evenement": "privilege_escalation",
            "criticite": "critique",
            "donnees_brutes": {"user": "jdupont"},
        },
    )
    r2 = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "wazuh",
            "horodatage": "2026-12-05T13:01:00Z",
            "ressource_concernee": "dc-02",
            "type_evenement": "privilege_escalation",
            "criticite": "haute",
            "donnees_brutes": {"user": "test_svc"},
        },
    )
    assert r1.status_code == 201 and r2.status_code == 201

    approvals = client.get("/api/v1/approvals?status_filter=en_attente", headers=admin_headers).json()
    assert len(approvals) == 2
    app_approve_id = approvals[1]["id"]
    app_reject_id = approvals[0]["id"]

    # Un analyste ne peut pas approuver (403)
    forbidden = client.post(
        f"/api/v1/approvals/{app_approve_id}/approve",
        headers=analyst_headers,
        json={"comment": "Tentative non autorisée"},
    )
    assert forbidden.status_code == 403

    # L'admin approuve -> statut incident 'en cours' + exécution Shuffle créée
    approved = client.post(
        f"/api/v1/approvals/{app_approve_id}/approve",
        headers=admin_headers,
        json={"comment": "Compromission confirmée, isolation validée."},
    )
    assert approved.status_code == 200
    assert approved.json()["incident_status"] == "en cours"
    assert approved.json()["shuffle_execution_id"] is not None

    # L'admin refuse la seconde demande -> incident repasse en 'qualifié'
    rejected = client.post(
        f"/api/v1/approvals/{app_reject_id}/reject",
        headers=admin_headers,
        json={"comment": "Faux positif identifié lors du changement planifié."},
    )
    assert rejected.status_code == 200
    assert rejected.json()["incident_status"] == "qualifié"
    assert rejected.json()["shuffle_execution_id"] is None
