"""Garde-fous du contrat d'API partagé avec le front."""
from app.core.config import settings
from app.main import app

KEY = {"X-API-Key": settings.INGEST_API_KEY}


def _alert(resource, severity, event="brute_force"):
    return {"source": "wazuh", "timestamp": "2026-12-03T10:00:00Z", "resource": resource,
            "event_type": event, "severity": severity, "raw": {}}


def test_operation_ids_are_unique_and_readable():
    ids = [op["operationId"] for path in app.openapi()["paths"].values() for op in path.values()]
    assert len(ids) == len(set(ids))
    assert {"listIncidents", "getIncident", "approveAction", "rejectAction", "listUsers", "login"} <= set(ids)
    assert not any("_api_v1_" in i for i in ids)


def test_incidents_sorted_by_real_severity(client, auth):
    for res, sev in [("a", "medium"), ("b", "critical"), ("c", "low"), ("d", "high")]:
        client.post("/api/v1/alerts", json=_alert(res, sev), headers=KEY)
    desc = [i["severity"] for i in client.get("/api/v1/incidents?sort=-severity", headers=auth).json()]
    asc = [i["severity"] for i in client.get("/api/v1/incidents?sort=severity", headers=auth).json()]
    assert desc == ["critical", "high", "medium", "low"]
    assert asc == ["low", "medium", "high", "critical"]


def test_list_users_for_assignment(client, auth):
    users = client.get("/api/v1/users", headers=auth).json()
    assert users[0]["email"] == "admin@test.io"
    assert "hashed_password" not in users[0]
    assert client.get("/api/v1/users").status_code == 401


def test_action_detail_has_context_for_approval_screen(client, auth, monkeypatch):
    client.post("/api/v1/policies", headers=auth, json={
        "name": "Isoler hôte", "match": {"severity_min": "high"}, "action": "isolate_host",
        "workflow_id": "wf-1", "risk_level": "high", "requires_approval": True})
    client.post("/api/v1/alerts", json=_alert("srv-db-01", "critical", "malware_detected"), headers=KEY)
    a = client.get("/api/v1/actions?status=pending_approval", headers=auth).json()[0]
    assert a["incident_title"] == "malware_detected sur srv-db-01"
    assert a["incident_severity"] == "critical" and a["incident_resource"] == "srv-db-01"
    assert a["policy_name"] == "Isoler hôte" and a["risk_level"] == "high"
    assert client.get(f"/api/v1/actions/{a['id']}", headers=auth).json()["id"] == a["id"]


def test_dashboard_has_time_series(client, auth):
    client.post("/api/v1/alerts", json=_alert("a", "low"), headers=KEY)
    d = client.get("/api/v1/dashboard/summary?days=7", headers=auth).json()
    assert d["incidents_total"] == 1
    assert d["incidents_per_day"][0]["count"] == 1 and len(d["incidents_per_day"][0]["date"]) == 10
    assert d["alerts_per_day"][0]["count"] == 1
