from fastapi.testclient import TestClient

UI = "/api/ui"


def test_t12_ui_policies_rbac_and_crud(
    client: TestClient, admin_headers: dict, analyst_headers: dict
) -> None:
    # Unauthenticated rejected
    assert client.get(f"{UI}/policies").status_code == 401

    # Analyst can list policies (read-only) but cannot create/update/delete
    list_analyst = client.get(f"{UI}/policies", headers=analyst_headers)
    assert list_analyst.status_code == 200
    assert list_analyst.json() == []

    payload = {
        "name": "Blocage automatique brute-force SSH",
        "description": "Bloque l'IP source sur Wazuh ssh_brute_force.",
        "is_active": True,
        "priority": 10,
        "match_source": "wazuh",
        "match_event_type": "ssh_brute_force",
        "min_severity": "medium",
        "action_type": "block_source_ip",
        "shuffle_workflow_id": "wf-block-ip-firewall",
        "risk_level": "low",
        "requires_approval": False,
        "verification_check": "Vérifier le blocage pare-feu",
    }
    assert client.post(f"{UI}/policies", headers=analyst_headers, json=payload).status_code == 403

    # Admin creates a policy
    created_res = client.post(f"{UI}/policies", headers=admin_headers, json=payload)
    assert created_res.status_code == 201, created_res.text
    created = created_res.json()
    assert created["name"] == payload["name"]
    assert created["min_severity"] == "medium"
    assert created["risk_level"] == "low"
    assert created["is_active"] is True
    policy_id = created["id"]

    # Duplicate name returns 409
    assert client.post(f"{UI}/policies", headers=admin_headers, json=payload).status_code == 409

    # Analyst forbidden from PATCH / DELETE
    assert client.patch(f"{UI}/policies/{policy_id}", headers=analyst_headers, json={"is_active": False}).status_code == 403
    assert client.delete(f"{UI}/policies/{policy_id}", headers=analyst_headers).status_code == 403

    # Admin updates policy (toggle active + priority + requires_approval)
    updated_res = client.patch(
        f"{UI}/policies/{policy_id}",
        headers=admin_headers,
        json={"is_active": False, "priority": 5, "requires_approval": True, "min_severity": "high"},
    )
    assert updated_res.status_code == 200, updated_res.text
    updated = updated_res.json()
    assert updated["is_active"] is False
    assert updated["priority"] == 5
    assert updated["requires_approval"] is True
    assert updated["min_severity"] == "high"

    # Both roles see updated policy
    listed = client.get(f"{UI}/policies", headers=analyst_headers).json()
    assert len(listed) == 1 and listed[0]["id"] == policy_id

    # Admin deletes policy
    assert client.delete(f"{UI}/policies/{policy_id}", headers=admin_headers).status_code == 204
    assert client.get(f"{UI}/policies", headers=admin_headers).json() == []
    assert client.delete(f"{UI}/policies/{policy_id}", headers=admin_headers).status_code == 404
