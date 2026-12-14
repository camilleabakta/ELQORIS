"""T09 - Contrat d'interface /api/ui : conformité au contrat du frontend et scénario de bout en bout.

Les réponses sont validées contre frontend/openapi.json (le contrat attendu par l'interface React)
lorsque `jsonschema` est installé et que le fichier est présent dans le dépôt.
"""

import json
from datetime import datetime, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

UI = "/api/ui"
SPEC_PATH = Path(__file__).resolve().parents[2] / "frontend" / "openapi.json"


# ------------------------------------------------------------------ validation contre le contrat frontend


def _inline(node, spec):
    """Résout les $ref et convertit `nullable` (OpenAPI 3.0) en JSON Schema."""
    if isinstance(node, list):
        return [_inline(x, spec) for x in node]
    if not isinstance(node, dict):
        return node
    if "$ref" in node:
        return _inline(spec["components"]["schemas"][node["$ref"].split("/")[-1]], spec)
    out = {k: _inline(v, spec) for k, v in node.items() if k not in {"example", "description", "format"}}
    if out.pop("nullable", False):
        out = {"anyOf": [out, {"type": "null"}]}
    return out


def assert_contract(response, path: str, method: str = "get", code: int = 200) -> None:
    jsonschema = pytest.importorskip("jsonschema")
    if not SPEC_PATH.exists():
        pytest.skip("frontend/openapi.json absent")
    spec = json.loads(SPEC_PATH.read_text(encoding="utf-8"))
    assert response.status_code == code, response.text
    schema = spec["paths"][path][method]["responses"][str(code)]["content"]["application/json"]["schema"]
    jsonschema.validate(response.json(), _inline(schema, spec))


# ------------------------------------------------------------------ outils


def _ingest(client: TestClient, headers: dict, **overrides) -> str:
    body = {
        "source": "wazuh",
        "horodatage": datetime.now(timezone.utc).isoformat(),
        "ressource_concernee": "poste-12",
        "type_evenement": "c2_communication",
        "criticite": "haute",
        "donnees_brutes": {
            "src_ip": "198.51.100.23",
            "user": "m.leroy",
            "os": "Windows 11",
            "mitre_techniques": ["T1071.001"],
        },
        **overrides,
    }
    res = client.post("/api/v1/alerts", headers=headers, json=body)
    assert res.status_code in (200, 201), res.text
    return res.json()["incident_id"]


def _isolation_policy(client: TestClient, admin_headers: dict) -> None:
    res = client.post(
        "/api/v1/policies",
        headers=admin_headers,
        json={
            "name": "Isolation hôte C2",
            "match_event_type": "c2_communication",
            "min_criticite": "haute",
            "action_type": "isolate_host",
            "shuffle_workflow_id": "wf-isolate-endpoint",
            "risk_level": "critique",
            "requires_approval": True,
        },
    )
    assert res.status_code in (200, 201), res.text


def _act(client, headers, incident_id, action, **extra):
    return client.post(f"{UI}/incidents/{incident_id}/actions", headers=headers, json={"action": action, **extra})


# ------------------------------------------------------------------ authentification


def test_t09_auth_contract(client: TestClient, analyst_headers: dict) -> None:
    ok = client.post(f"{UI}/auth/login", json={"username": "analyste", "password": "AnalystPass123!"})
    assert_contract(ok, "/auth/login", "post")
    body = ok.json()
    assert body["token_type"] == "bearer"
    assert body["user"] == {"username": "analyste", "display_name": "Analyste Test", "role": "analyst"}

    assert client.post(f"{UI}/auth/login", json={"username": "analyste", "password": "faux-mot-de-passe"}).status_code == 401
    assert client.post(f"{UI}/auth/login", json={"username": "a", "password": "x"}).status_code == 401

    me = client.get(f"{UI}/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert_contract(me, "/auth/me")
    assert client.get(f"{UI}/auth/me").status_code == 401
    assert client.post(f"{UI}/auth/logout").status_code == 204


def test_t09_all_endpoints_require_authentication(client: TestClient) -> None:
    for path in ("/incidents", "/incidents/x", "/incidents/x/alerts", "/incidents/x/audit", "/approvals", "/dashboard/stats"):
        assert client.get(f"{UI}{path}").status_code == 401, path
    assert client.post(f"{UI}/incidents/x/actions", json={"action": "qualify"}).status_code == 401
    assert client.post(f"{UI}/approvals/x/decision", json={"decision": "approve", "justification": "ok"}).status_code == 401


# ------------------------------------------------------------------ parcours complet


def test_t09_incident_lifecycle_through_ui_contract(
    client: TestClient, admin_headers: dict, analyst_headers: dict
) -> None:
    incident_id = _ingest(client, analyst_headers)
    _isolation_policy(client, admin_headers)  # créée après l'ingestion : la réponse sera lancée à la main

    # Liste, filtres, tri, pagination
    page = client.get(f"{UI}/incidents", headers=analyst_headers)
    assert_contract(page, "/incidents")
    assert page.json()["total"] == 1 and page.json()["page"] == 1 and page.json()["page_size"] == 10
    item = page.json()["items"][0]
    assert (item["severity"], item["status"], item["source"], item["resource"]) == ("high", "new", "wazuh", "poste-12")
    assert item["mitre_techniques"] == ["T1071.001"]
    assert item["anomaly_score"] == 0 and item["anomaly_band"] == "low"  # pas de service IA configuré

    assert client.get(f"{UI}/incidents?severity=critical", headers=analyst_headers).json()["total"] == 0
    assert client.get(f"{UI}/incidents?status=new&resource=poste-12", headers=analyst_headers).json()["total"] == 1
    assert client.get(f"{UI}/incidents?resource=poste", headers=analyst_headers).json()["total"] == 0  # ressource exacte
    assert client.get(f"{UI}/incidents?sort=severity&order=asc", headers=analyst_headers).status_code == 200
    assert client.get(f"{UI}/incidents?page_size=101", headers=analyst_headers).status_code == 422
    assert client.get(f"{UI}/incidents?severity=grave", headers=analyst_headers).status_code == 422

    # Détail, alertes
    detail = client.get(f"{UI}/incidents/{incident_id}", headers=analyst_headers)
    assert_contract(detail, "/incidents/{incident_id}")
    d = detail.json()
    assert [a["action"] for a in d["allowed_actions"]] == ["qualify", "assign"]
    assert "Analyste Test" in d["assignable_to"]
    assert d["resource_context"]["host"] == "poste-12" and d["resource_context"]["ip"] == "198.51.100.23"
    assert {"type": "ip", "value": "198.51.100.23"} in d["resource_context"]["iocs"]
    assert d["timeline"][0]["kind"] == "alert"
    assert_contract(client.get(f"{UI}/incidents/{incident_id}/alerts", headers=analyst_headers), "/incidents/{incident_id}/alerts")
    assert client.get(f"{UI}/incidents/inconnu", headers=analyst_headers).status_code == 404

    # Actions : refus hors état, validation, puis enchaînement
    assert _act(client, analyst_headers, incident_id, "launch_response").status_code == 409
    assert _act(client, analyst_headers, incident_id, "assign").status_code == 422
    assert _act(client, analyst_headers, incident_id, "assign", assignee="Inconnu").status_code == 422
    assigned = _act(client, analyst_headers, incident_id, "assign", assignee="Analyste Test")
    assert_contract(assigned, "/incidents/{incident_id}/actions", "post")
    assert assigned.json()["assignee"] == "Analyste Test"

    qualified = _act(client, analyst_headers, incident_id, "qualify")
    assert qualified.json()["status"] == "qualified"
    assert {"action": "launch_response", "requires_approval": True} in qualified.json()["allowed_actions"]

    launched = _act(client, analyst_headers, incident_id, "launch_response")
    assert_contract(launched, "/incidents/{incident_id}/actions", "post")
    assert launched.json()["status"] == "pending_approval"
    assert launched.json()["allowed_actions"] == []

    # Circuit d'approbation
    approvals = client.get(f"{UI}/approvals", headers=analyst_headers)
    assert_contract(approvals, "/approvals")
    assert len(approvals.json()) == 1
    approval = approvals.json()[0]
    assert approval["action"] == "Isoler l'hôte du réseau" and approval["status"] == "pending"
    assert approval["risk_level"] == "high" and approval["requested_by"] == "Analyste Test"
    assert approval["incident_id"] == incident_id and approval["severity"] == "high"

    decision_url = f"{UI}/approvals/{approval['id']}/decision"
    body = {"decision": "approve", "justification": "Hôte confirmé compromis."}
    assert client.post(decision_url, headers=analyst_headers, json=body).status_code == 403
    assert client.post(decision_url, headers=admin_headers, json={"decision": "approve", "justification": ""}).status_code == 422
    assert client.post(decision_url, headers=admin_headers, json={"decision": "approve", "justification": "   "}).status_code == 422
    assert client.post(f"{UI}/approvals/inconnu/decision", headers=admin_headers, json=body).status_code == 404

    decided = client.post(decision_url, headers=admin_headers, json=body)
    assert_contract(decided, "/approvals/{approval_id}/decision", "post")
    assert decided.json()["approval"]["status"] == "approved"
    assert decided.json()["approval"]["justification"] == "Hôte confirmé compromis."
    assert decided.json()["incident"]["status"] == "in_progress"
    assert client.post(decision_url, headers=admin_headers, json=body).status_code == 409  # déjà traitée
    assert client.get(f"{UI}/approvals", headers=analyst_headers).json() == []

    # Audit et chronologie
    audit = client.get(f"{UI}/incidents/{incident_id}/audit", headers=analyst_headers)
    assert_contract(audit, "/incidents/{incident_id}/audit")
    labels = " | ".join(e["action"] for e in audit.json())
    assert "Réponse approuvée" in labels and "Hôte confirmé compromis." in labels and "Workflow Shuffle déclenché" in labels
    assert "Admin Test" in {e["actor"] for e in audit.json()}
    after = client.get(f"{UI}/incidents/{incident_id}", headers=analyst_headers)
    assert_contract(after, "/incidents/{incident_id}")
    assert any(e["kind"] == "analyst" for e in after.json()["timeline"])

    # Résolution puis clôture : bloquée tant que l'effet Shuffle n'est pas vérifié
    resolved = _act(client, analyst_headers, incident_id, "resolve")
    assert resolved.json()["status"] == "resolved"
    blocked = _act(client, analyst_headers, incident_id, "close")
    assert blocked.status_code == 409 and "Clôture impossible" in blocked.json()["detail"]

    execution = client.get("/api/v1/shuffle/executions", headers=analyst_headers).json()[0]
    verify = client.post(
        f"/api/v1/shuffle/executions/{execution['id']}/verify",
        headers=analyst_headers,
        json={"passed": True, "details": "Hôte isolé et vérifié."},
    )
    assert verify.status_code == 200
    closed = _act(client, analyst_headers, incident_id, "close")
    assert closed.status_code == 200 and closed.json()["status"] == "closed"

    # Tableau de bord
    stats = client.get(f"{UI}/dashboard/stats", headers=analyst_headers)
    assert_contract(stats, "/dashboard/stats")
    s = stats.json()
    assert s["days"] == 14 and len(s["timeline"]) == 14
    assert s["timeline"][-1]["date"] == datetime.now(timezone.utc).date().isoformat() and s["timeline"][-1]["count"] == 1
    assert s["totals"]["open"] == 0 and s["totals"]["mttr_minutes"] is not None and s["totals"]["avg_anomaly_score"] is None
    assert {x["status"]: x["count"] for x in s["by_status"]}["closed"] == 1
    assert [x["severity"] for x in s["by_severity"]] == ["critical", "high", "medium", "low", "info"]
    assert s["top_resources"] == [{"resource": "poste-12", "count": 1}] and s["recent"][0]["id"] == incident_id


def test_t09_automatic_policy_creates_pending_approval_at_ingestion(
    client: TestClient, admin_headers: dict, analyst_headers: dict
) -> None:
    _isolation_policy(client, admin_headers)  # politique déjà en place : le moteur réagit dès l'ingestion
    incident_id = _ingest(client, analyst_headers)
    detail = client.get(f"{UI}/incidents/{incident_id}", headers=analyst_headers)
    assert_contract(detail, "/incidents/{incident_id}")
    assert detail.json()["status"] == "pending_approval" and detail.json()["allowed_actions"] == []
    approvals = client.get(f"{UI}/approvals", headers=admin_headers)
    assert_contract(approvals, "/approvals")
    assert [a["incident_id"] for a in approvals.json()] == [incident_id]
    assert approvals.json()[0]["target"] == "198.51.100.23" or approvals.json()[0]["target"] == "poste-12"


def test_t09_refusal_returns_incident_to_qualified(client: TestClient, admin_headers: dict, analyst_headers: dict) -> None:
    incident_id = _ingest(client, analyst_headers)
    _isolation_policy(client, admin_headers)
    _act(client, analyst_headers, incident_id, "qualify")
    _act(client, analyst_headers, incident_id, "launch_response")
    approval = client.get(f"{UI}/approvals", headers=admin_headers).json()[0]
    refused = client.post(
        f"{UI}/approvals/{approval['id']}/decision",
        headers=admin_headers,
        json={"decision": "refuse", "justification": "Faux positif."},
    )
    assert_contract(refused, "/approvals/{approval_id}/decision", "post")
    assert refused.json()["approval"]["status"] == "refused"
    assert refused.json()["incident"]["status"] == "qualified"


def test_t09_qualified_incident_without_policy_can_be_resolved(client: TestClient, analyst_headers: dict) -> None:
    incident_id = _ingest(client, analyst_headers, type_evenement="port_scan", criticite="faible")
    qualified = _act(client, analyst_headers, incident_id, "qualify").json()
    assert [a["action"] for a in qualified["allowed_actions"]] == ["assign", "resolve"]
    assert _act(client, analyst_headers, incident_id, "launch_response").status_code == 409
    assert _act(client, analyst_headers, incident_id, "resolve").json()["status"] == "resolved"


def test_t09_dashboard_when_empty_and_invalid_window(client: TestClient, analyst_headers: dict) -> None:
    empty = client.get(f"{UI}/dashboard/stats?days=7", headers=analyst_headers)
    assert_contract(empty, "/dashboard/stats")
    body = empty.json()
    assert body["days"] == 7 and len(body["timeline"]) == 7
    assert body["totals"] == {"open": 0, "critical": 0, "pending_approval": 0, "mttr_minutes": None, "avg_anomaly_score": None}
    assert body["recent"] == [] and body["top_resources"] == []
    assert client.get(f"{UI}/dashboard/stats?days=10", headers=analyst_headers).status_code == 422
