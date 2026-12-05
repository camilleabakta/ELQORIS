from fastapi.testclient import TestClient

from app.core.config import get_settings


def test_t07_shuffle_trigger_callback_and_preclosure_verification(
    client: TestClient,
    analyst_headers: dict,
) -> None:
    settings = get_settings()

    alert_res = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "suricata",
            "horodatage": "2026-12-05T14:00:00Z",
            "ressource_concernee": "srv-app-03",
            "type_evenement": "malware_beacon",
            "criticite": "critique",
            "donnees_brutes": {"src_ip": "10.10.10.33"},
        },
    )
    incident_id = alert_res.json()["incident_id"]

    # Déclenchement Shuffle
    trig = client.post(
        "/api/v1/shuffle/trigger",
        headers=analyst_headers,
        json={"incident_id": incident_id, "workflow_id": "wf-block-egress"},
    )
    assert trig.status_code == 201
    execution_id = trig.json()["id"]

    # Tentative de clôture avant vérification d'effet -> bloquée (409)
    blocked_close = client.patch(
        f"/api/v1/incidents/{incident_id}",
        headers=analyst_headers,
        json={"status": "clos", "comment": "Tentative de clôture prématurée"},
    )
    assert blocked_close.status_code == 409

    # Callback webhook sans secret -> 401
    bad_cb = client.post(
        "/api/v1/shuffle/callback",
        json={"execution_id": execution_id, "status": "succes", "result_payload": {"blocked": True}},
    )
    assert bad_cb.status_code == 401

    # Callback webhook avec secret valide
    good_cb = client.post(
        "/api/v1/shuffle/callback",
        headers={"X-Shuffle-Secret": settings.SHUFFLE_WEBHOOK_SECRET},
        json={"execution_id": execution_id, "status": "succes", "result_payload": {"rule_added": True}},
    )
    assert good_cb.status_code == 200
    assert good_cb.json()["status"] == "succes"

    # Vérification de l'effet avant clôture
    verify = client.post(
        f"/api/v1/shuffle/executions/{execution_id}/verify",
        headers=analyst_headers,
        json={"passed": True, "details": "Trafic sortant vers C2 coupé et vérifié sur le pare-feu."},
    )
    assert verify.status_code == 200
    assert verify.json()["effect_verified"] is True

    # L'incident est maintenant 'résolu' et peut être passé à 'clos'
    inc_detail = client.get(f"/api/v1/incidents/{incident_id}", headers=analyst_headers).json()
    assert inc_detail["status"] == "résolu"

    close_ok = client.patch(
        f"/api/v1/incidents/{incident_id}",
        headers=analyst_headers,
        json={"status": "clos", "comment": "Remédiation vérifiée et validée."},
    )
    assert close_ok.status_code == 200
    assert close_ok.json()["status"] == "clos"
    assert close_ok.json()["closed_at"] is not None
