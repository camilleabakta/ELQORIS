"""Circuit politique -> approbation -> Shuffle -> vérification -> clôture (B6 à B8)."""
import pytest

from app.core.config import settings
from app.services import shuffle

KEY = {"X-API-Key": settings.INGEST_API_KEY}
ALERT = {"source": "wazuh", "timestamp": "2026-12-03T10:00:00Z", "resource": "srv-web-01",
         "event_type": "brute_force", "severity": "high", "raw": {"src_ip": "203.0.113.45"}}
POLICY = {"name": "Bloquer IP brute force", "match": {"severity_min": "high", "event_type": "brute_force"},
          "action": "block_ip", "workflow_id": "wf-123", "risk_level": "high", "requires_approval": True}


@pytest.fixture(autouse=True)
def fake_shuffle(monkeypatch):
    calls = {"triggered": 0}

    def trigger(workflow_id, payload):
        calls["triggered"] += 1
        return "exec-1"

    monkeypatch.setattr(shuffle, "trigger_workflow", trigger)
    monkeypatch.setattr(shuffle, "get_execution", lambda wf, ex: {"status": "FINISHED"})
    return calls


@pytest.fixture()
def analyst_auth(client, auth):
    client.post("/api/v1/auth/users", headers=auth,
                json={"email": "ana@test.io", "password": "password123", "role": "analyst"})
    r = client.post("/api/v1/auth/login", data={"username": "ana@test.io", "password": "password123"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _pending_action(client, auth, policy=POLICY):
    assert client.post("/api/v1/policies", json=policy, headers=auth).status_code == 201
    inc_id = client.post("/api/v1/alerts", json=ALERT, headers=KEY).json()["incident_id"]
    actions = client.get("/api/v1/actions", headers=auth).json()
    return inc_id, actions[0]


def test_policy_creates_pending_action(client, auth, fake_shuffle):
    inc_id, action = _pending_action(client, auth)
    assert action["status"] == "pending_approval"
    assert client.get(f"/api/v1/incidents/{inc_id}", headers=auth).json()["status"] == "pending_approval"
    assert fake_shuffle["triggered"] == 0  # rien ne part sans approbation


def test_low_severity_does_not_match(client, auth):
    client.post("/api/v1/policies", json=POLICY, headers=auth)
    client.post("/api/v1/alerts", json={**ALERT, "severity": "low"}, headers=KEY)
    assert client.get("/api/v1/actions", headers=auth).json() == []


def test_analyst_cannot_approve_or_create_policy(client, auth, analyst_auth):
    _, action = _pending_action(client, auth)
    r = client.post(f"/api/v1/actions/{action['id']}/approve", json={"justification": "ok ok"}, headers=analyst_auth)
    assert r.status_code == 403
    assert client.post("/api/v1/policies", json=POLICY, headers=analyst_auth).status_code == 403


def test_justification_required(client, auth):
    _, action = _pending_action(client, auth)
    r = client.post(f"/api/v1/actions/{action['id']}/approve", json={"justification": ""}, headers=auth)
    assert r.status_code == 422


def test_approve_triggers_shuffle_once(client, auth, fake_shuffle):
    _, action = _pending_action(client, auth)
    r = client.post(f"/api/v1/actions/{action['id']}/approve", json={"justification": "IP malveillante"}, headers=auth)
    assert r.status_code == 200
    assert r.json()["status"] == "running" and r.json()["shuffle_execution_id"] == "exec-1"
    assert fake_shuffle["triggered"] == 1
    # double décision interdite
    again = client.post(f"/api/v1/actions/{action['id']}/reject", json={"justification": "trop tard"}, headers=auth)
    assert again.status_code == 409
    assert fake_shuffle["triggered"] == 1


def test_reject_does_not_trigger_shuffle(client, auth, fake_shuffle):
    _, action = _pending_action(client, auth)
    r = client.post(f"/api/v1/actions/{action['id']}/reject", json={"justification": "faux positif"}, headers=auth)
    assert r.json()["status"] == "rejected"
    assert fake_shuffle["triggered"] == 0


def test_shuffle_failure_marks_action_failed(client, auth, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("Shuffle injoignable")
    monkeypatch.setattr(shuffle, "trigger_workflow", boom)
    _, action = _pending_action(client, auth)
    r = client.post(f"/api/v1/actions/{action['id']}/approve", json={"justification": "test échec"}, headers=auth)
    assert r.json()["status"] == "failed"


def test_cannot_close_before_effect_verified(client, auth):
    inc_id, action = _pending_action(client, auth)
    client.post(f"/api/v1/actions/{action['id']}/approve", json={"justification": "validé"}, headers=auth)
    assert client.patch(f"/api/v1/incidents/{inc_id}", json={"status": "resolved"}, headers=auth).status_code == 200
    blocked = client.patch(f"/api/v1/incidents/{inc_id}", json={"status": "closed"}, headers=auth)
    assert blocked.status_code == 409  # effet non vérifié

    synced = client.post(f"/api/v1/actions/{action['id']}/sync", headers=auth).json()
    assert synced["status"] == "verified"
    assert client.patch(f"/api/v1/incidents/{inc_id}", json={"status": "closed"}, headers=auth).status_code == 200


def test_audit_trail_records_decision(client, auth):
    _, action = _pending_action(client, auth)
    client.post(f"/api/v1/actions/{action['id']}/approve", json={"justification": "validé"}, headers=auth)
    actions = {e["action"] for e in client.get("/api/v1/audit", headers=auth).json()}
    assert {"action_created", "action_approved", "action_executed"} <= actions
