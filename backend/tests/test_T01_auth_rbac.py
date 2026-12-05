from fastapi.testclient import TestClient


def test_t01_login_and_rbac(client: TestClient, admin_headers: dict, analyst_headers: dict) -> None:
    # Santé sans authentification
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    # Échec de connexion avec mauvais mot de passe
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"username_or_email": "admin", "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

    # Endpoint protégé sans token -> 401
    unauth = client.get("/api/v1/auth/me")
    assert unauth.status_code == 401

    # Profil analyste valide
    me = client.get("/api/v1/auth/me", headers=analyst_headers)
    assert me.status_code == 200
    assert me.json()["role"] == "analyste"

    # Un analyste ne peut pas créer un utilisateur (403)
    forbidden = client.post(
        "/api/v1/auth/users",
        headers=analyst_headers,
        json={
            "email": "nouveau@elqoris.io",
            "username": "nouveau",
            "full_name": "Nouveau SOC",
            "password": "StrongPassword123!",
            "role": "analyste",
        },
    )
    assert forbidden.status_code == 403

    # Un admin peut créer un nouvel utilisateur (201)
    created = client.post(
        "/api/v1/auth/users",
        headers=admin_headers,
        json={
            "email": "nouveau@elqoris.io",
            "username": "nouveau",
            "full_name": "Nouveau SOC",
            "password": "StrongPassword123!",
            "role": "analyste",
        },
    )
    assert created.status_code == 201
    assert created.json()["username"] == "nouveau"
