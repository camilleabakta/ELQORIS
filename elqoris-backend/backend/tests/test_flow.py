from app.core.config import settings

ALERT = {"source": "wazuh", "timestamp": "2026-12-03T10:00:00Z", "resource": "srv-web-01",
         "event_type": "brute_force", "severity": "medium", "raw": {"src_ip": "10.0.0.5"}}
KEY = {"X-API-Key": settings.INGEST_API_KEY}


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_protected(client):
    assert client.get("/api/v1/incidents").status_code == 401


def test_ingest_requires_key(client):
    assert client.post("/api/v1/alerts", json=ALERT).status_code in (401, 422)


def test_correlation_groups_alerts(client, auth):
    a1 = client.post("/api/v1/alerts", json=ALERT, headers=KEY).json()
    a2 = client.post("/api/v1/alerts", json={**ALERT, "severity": "high"}, headers=KEY).json()
    assert a1["incident_id"] == a2["incident_id"]
    inc = client.get(f"/api/v1/incidents/{a1['incident_id']}", headers=auth).json()
    assert inc["severity"] == "high" and len(inc["alerts"]) == 2


def test_invalid_transition(client, auth):
    inc_id = client.post("/api/v1/alerts", json=ALERT, headers=KEY).json()["incident_id"]
    r = client.patch(f"/api/v1/incidents/{inc_id}", json={"status": "resolved"}, headers=auth)
    assert r.status_code == 409
