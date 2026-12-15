"""Tests sur le formatage lisible des titres d'incidents et des types d'événements."""

from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.alert import Alert
from app.models.incident import Incident


def test_t10_wazuh_and_suricata_titles_omit_severity_prefix_and_use_probe_description(
    client: TestClient, analyst_headers: dict
) -> None:
    wazuh_resp = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "wazuh",
            "horodatage": "2026-12-15T12:51:00Z",
            "ressource_concernee": "target-01",
            "type_evenement": "wazuh_19004_sca_summary_cis_ubuntu_linux_24_04_lts_benchmark_v1_0_0_score_less_than_50_46",
            "criticite": "moyenne",
            "donnees_brutes": {
                "rule": {
                    "id": "19004",
                    "level": 7,
                    "description": "SCA summary: CIS Ubuntu Linux 24.04 LTS Benchmark v1.0.0: Score less than 50% (46).",
                }
            },
        },
    )
    assert wazuh_resp.status_code == 201, wazuh_resp.text
    wazuh_inc_id = wazuh_resp.json()["incident_id"]

    suricata_resp = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "suricata",
            "horodatage": "2026-12-15T13:18:00Z",
            "ressource_concernee": "192.168.80.10",
            "type_evenement": "et_scan_nmap_scripting_engine",
            "criticite": "faible",
            "donnees_brutes": {
                "alert": {"signature": "ET SCAN Nmap Scripting Engine User-Agent Detected", "severity": 3}
            },
        },
    )
    assert suricata_resp.status_code == 201, suricata_resp.text
    suricata_inc_id = suricata_resp.json()["incident_id"]

    ui_list = client.get("/api/ui/incidents", headers=analyst_headers)
    assert ui_list.status_code == 200
    by_id = {item["id"]: item for item in ui_list.json()["items"]}

    wazuh_title = by_id[wazuh_inc_id]["title"]
    assert not wazuh_title.startswith("[")
    assert wazuh_title == (
        "SCA summary: CIS Ubuntu Linux 24.04 LTS Benchmark v1.0.0: Score less than 50% (46) "
        "(règle Wazuh 19004) sur target-01"
    )

    suricata_title = by_id[suricata_inc_id]["title"]
    assert not suricata_title.startswith("[")
    assert suricata_title == "ET SCAN Nmap Scripting Engine User-Agent Detected sur 192.168.80.10"

    alerts = client.get(f"/api/ui/incidents/{wazuh_inc_id}/alerts", headers=analyst_headers).json()
    assert alerts[0]["event_type"] == (
        "SCA summary: CIS Ubuntu Linux 24.04 LTS Benchmark v1.0.0: Score less than 50% (46) (règle Wazuh 19004)"
    )

    detail = client.get(f"/api/ui/incidents/{wazuh_inc_id}", headers=analyst_headers).json()
    assert "SCA summary: CIS Ubuntu Linux 24.04 LTS Benchmark v1.0.0" in detail["timeline"][0]["title"]


def test_t10_legacy_bracket_titles_are_cleaned_in_ui_views(
    client: TestClient, db_session: Session, analyst_headers: dict
) -> None:
    now = datetime.now(timezone.utc)
    incident = Incident(
        title="[MOYENNE] wazuh_5902_new_user_added_to_the_system sur target-01",
        description="Incident existant",
        status="nouveau",
        criticite="critique",
        ressource_concernee="target-01",
        type_evenement="wazuh_5902_new_user_added_to_the_system",
        correlation_key="target-01::wazuh_5902_new_user_added_to_the_system",
        alert_count=1,
        created_at=now,
        updated_at=now,
    )
    db_session.add(incident)
    db_session.flush()
    db_session.add(
        Alert(
            source="wazuh",
            horodatage=now,
            ressource_concernee="target-01",
            type_evenement="wazuh_5902_new_user_added_to_the_system",
            criticite="moyenne",
            donnees_brutes={"rule": {"id": "5902", "description": "New user added to the system."}},
            correlation_key="target-01::wazuh_5902_new_user_added_to_the_system",
            incident_id=incident.id,
            created_at=now,
        )
    )
    db_session.commit()

    detail = client.get(f"/api/ui/incidents/{incident.id}", headers=analyst_headers)
    assert detail.status_code == 200
    assert detail.json()["title"] == "New user added to the system (règle Wazuh 5902) sur target-01"
