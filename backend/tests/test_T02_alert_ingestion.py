from fastapi.testclient import TestClient

from app.core.config import get_settings


def test_t02_ingest_valid_and_invalid_alerts(client: TestClient, analyst_headers: dict) -> None:
    settings = get_settings()

    # Ingestion via clé sonde X-Ingest-Key (Wazuh)
    wazuh_alert = {
        "source": "wazuh",
        "horodatage": "2026-12-05T10:00:00Z",
        "ressource_concernee": "srv-web-01",
        "type_evenement": "ssh_brute_force",
        "criticite": "haute",
        "donnees_brutes": {"src_ip": "198.51.100.12", "attempts": 15},
    }
    res_probe = client.post(
        "/api/v1/alerts",
        headers={"X-Ingest-Key": settings.INGEST_API_KEY},
        json=wazuh_alert,
    )
    assert res_probe.status_code == 201, res_probe.text
    body = res_probe.json()
    assert body["alert"]["source"] == "wazuh"
    assert body["incident_created"] is True

    # Ingestion via JWT (Suricata)
    suricata_alert = {
        "source": "suricata",
        "horodatage": "2026-12-05T10:02:00Z",
        "ressource_concernee": "fw-edge-02",
        "type_evenement": "port_scan",
        "criticite": "moyenne",
        "donnees_brutes": {"src_ip": "203.0.113.99", "proto": "TCP"},
    }
    res_jwt = client.post("/api/v1/alerts", headers=analyst_headers, json=suricata_alert)
    assert res_jwt.status_code == 201

    # Rejet Pydantic sur source inconnue ou champ manquant (422)
    invalid_alert = {
        "source": "unknown_probe",
        "horodatage": "2026-12-05T10:05:00Z",
        "ressource_concernee": "srv-web-01",
        "type_evenement": "port_scan",
        "criticite": "haute",
        "donnees_brutes": {},
    }
    res_invalid = client.post("/api/v1/alerts", headers=analyst_headers, json=invalid_alert)
    assert res_invalid.status_code == 422

    # Liste des alertes stockées
    listing = client.get("/api/v1/alerts", headers=analyst_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 2
