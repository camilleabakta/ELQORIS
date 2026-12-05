from fastapi.testclient import TestClient


def test_t03_correlation_grouping_and_severity_escalation(client: TestClient, analyst_headers: dict) -> None:
    # 5 alertes similaires sur la même ressource et le même événement dans la fenêtre -> 1 incident + escalade 'haute'
    incident_ids = set()
    for i in range(5):
        resp = client.post(
            "/api/v1/alerts",
            headers=analyst_headers,
            json={
                "source": "wazuh",
                "horodatage": f"2026-12-05T10:0{i}:00Z",
                "ressource_concernee": "db-prod-01",
                "type_evenement": "sql_injection_attempt",
                "criticite": "faible",
                "donnees_brutes": {"attempt": i + 1},
            },
        )
        assert resp.status_code == 201
        incident_ids.add(resp.json()["incident_id"])

    assert len(incident_ids) == 1
    incident_id = next(iter(incident_ids))

    detail = client.get(f"/api/v1/incidents/{incident_id}", headers=analyst_headers)
    assert detail.status_code == 200
    data = detail.json()
    assert data["alert_count"] == 5
    # Volume >= 5 -> escaladé automatiquement à 'haute'
    assert data["criticite"] == "haute"
    assert len(data["alerts"]) == 5

    # Alerte sur une autre ressource -> nouvel incident distinct
    other = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "suricata",
            "horodatage": "2026-12-05T10:06:00Z",
            "ressource_concernee": "db-prod-02",
            "type_evenement": "sql_injection_attempt",
            "criticite": "moyenne",
            "donnees_brutes": {"attempt": 1},
        },
    )
    assert other.status_code == 201
    assert other.json()["incident_created"] is True
    assert other.json()["incident_id"] != incident_id

    # Alerte sur la même ressource+événement mais hors fenêtre (> 30 min) -> nouvel incident
    out_of_window = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "wazuh",
            "horodatage": "2026-12-05T12:00:00Z",
            "ressource_concernee": "db-prod-01",
            "type_evenement": "sql_injection_attempt",
            "criticite": "faible",
            "donnees_brutes": {"attempt": 99},
        },
    )
    assert out_of_window.status_code == 201
    assert out_of_window.json()["incident_created"] is True
    assert out_of_window.json()["incident_id"] != incident_id
