from fastapi.testclient import TestClient


def test_t04_incident_crud_filter_assign_and_history(client: TestClient, analyst_headers: dict) -> None:
    ingest = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "suricata",
            "horodatage": "2026-12-05T11:00:00Z",
            "ressource_concernee": "api-gw-01",
            "type_evenement": "dos_syn_flood",
            "criticite": "haute",
            "donnees_brutes": {"pps": 12000},
        },
    )
    incident_id = ingest.json()["incident_id"]

    # Récupérer l'ID de l'analyste pour l'affectation
    me = client.get("/api/v1/auth/me", headers=analyst_headers).json()

    # Qualification + affectation
    patch_res = client.patch(
        f"/api/v1/incidents/{incident_id}",
        headers=analyst_headers,
        json={
            "status": "qualifié",
            "assigned_to_id": me["id"],
            "comment": "Incident confirmé par le SOC L1",
        },
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()
    assert updated["status"] == "qualifié"
    assert updated["assigned_to_id"] == me["id"]

    # Transition invalide ('qualifié' -> 'nouveau') doit être rejetée
    invalid_tx = client.patch(
        f"/api/v1/incidents/{incident_id}",
        headers=analyst_headers,
        json={"status": "nouveau", "comment": "Retour arrière invalide"},
    )
    assert invalid_tx.status_code == 422

    # Historique présent
    history = client.get(f"/api/v1/incidents/{incident_id}/history", headers=analyst_headers)
    assert history.status_code == 200
    assert len(history.json()) >= 2

    # Filtrage & stats tableau de bord
    filtered = client.get("/api/v1/incidents?status=qualifié&criticite=haute", headers=analyst_headers)
    assert filtered.status_code == 200
    assert filtered.json()["total"] == 1

    stats = client.get("/api/v1/incidents/stats", headers=analyst_headers)
    assert stats.status_code == 200
    assert stats.json()["by_status"]["qualifié"] == 1
