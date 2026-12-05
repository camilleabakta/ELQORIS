from fastapi.testclient import TestClient


def test_t05_policy_engine_auto_vs_approval(
    client: TestClient,
    admin_headers: dict,
    analyst_headers: dict,
) -> None:
    # Politique 1 : faible risque, pas d'approbation requise
    p_low = client.post(
        "/api/v1/policies",
        headers=admin_headers,
        json={
            "name": "Blocage IP SSH auto",
            "match_source": "wazuh",
            "match_event_type": "ssh_brute_force",
            "min_criticite": "moyenne",
            "action_type": "block_ip",
            "shuffle_workflow_id": "wf-block-ip",
            "risk_level": "faible",
            "requires_approval": False,
        },
    )
    assert p_low.status_code == 201

    # Politique 2 : haut risque, approbation obligatoire
    p_high = client.post(
        "/api/v1/policies",
        headers=admin_headers,
        json={
            "name": "Isolation hôte C2",
            "match_event_type": "c2_communication",
            "min_criticite": "haute",
            "action_type": "isolate_host",
            "shuffle_workflow_id": "wf-isolate-host",
            "risk_level": "critique",
            "requires_approval": True,
        },
    )
    assert p_high.status_code == 201

    # Alerte 1 -> déclenche Shuffle directement ('en cours')
    res1 = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "wazuh",
            "horodatage": "2026-12-05T12:00:00Z",
            "ressource_concernee": "bastion-01",
            "type_evenement": "ssh_brute_force",
            "criticite": "haute",
            "donnees_brutes": {"src_ip": "192.0.2.55"},
        },
    )
    assert res1.status_code == 201
    assert res1.json()["incident_status"] == "en cours"

    # Alerte 2 -> crée une demande d'approbation ('en attente d'approbation')
    res2 = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "suricata",
            "horodatage": "2026-12-05T12:05:00Z",
            "ressource_concernee": "workstation-42",
            "type_evenement": "c2_communication",
            "criticite": "critique",
            "donnees_brutes": {"dst_ip": "198.51.100.77"},
        },
    )
    assert res2.status_code == 201
    assert res2.json()["incident_status"] == "en attente d'approbation"

    approvals = client.get("/api/v1/approvals?status_filter=en_attente", headers=admin_headers)
    assert approvals.status_code == 200
    assert len(approvals.json()) == 1
