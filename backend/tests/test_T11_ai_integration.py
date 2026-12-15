from datetime import datetime, timezone
from pathlib import Path
import sys

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
import httpx
from sqlalchemy import create_engine, inspect

from app.core.config import get_settings
from app.services import correlation_service


class _DummyResponse:
    def __init__(self, payload: dict) -> None:
        self._payload = payload

    def raise_for_status(self) -> None:
        return None

    def json(self) -> dict:
        return self._payload


def test_t11_ai_factors_and_explanation_persisted_and_exposed(
    client: TestClient, analyst_headers: dict, monkeypatch
) -> None:
    monkeypatch.setenv("AI_SERVICE_URL", "http://ai.test:8001")
    get_settings.cache_clear()

    expected_factors = [
        {"label": "IP source externe jamais vue sur cette ressource", "contribution": 55},
        {"label": "Volume 6 fois supérieur à l'habitude", "contribution": 45},
    ]
    expected_explanation = (
        "Score d'anomalie 88/100 (baseline par ressource). "
        "Écarts principaux : « ip source externe jamais vue sur cette ressource » (55 %)."
    )

    def _fake_post(_url: str, **_kwargs):
        return _DummyResponse(
            {
                "anomaly_score": 0.88,
                "factors": expected_factors,
                "explanation": expected_explanation,
            }
        )

    monkeypatch.setattr(correlation_service.httpx, "post", _fake_post)

    res = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "wazuh",
            "horodatage": datetime.now(timezone.utc).isoformat(),
            "ressource_concernee": "srv-web-01",
            "type_evenement": "ssh_brute_force",
            "criticite": "haute",
            "donnees_brutes": {"src_ip": "185.220.101.45", "attempts": 18},
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["alert"]["ai_anomaly_score"] == 0.88
    assert body["alert"]["ai_factors"] == expected_factors
    assert body["alert"]["ai_explanation"] == expected_explanation

    detail = client.get(f"/api/ui/incidents/{body['incident_id']}", headers=analyst_headers)
    assert detail.status_code == 200, detail.text
    d = detail.json()
    assert d["anomaly_score"] == 88
    assert d["anomaly_band"] == "high"
    assert d["anomaly_factors"] == expected_factors
    assert d["anomaly_explanation"] == expected_explanation


def test_t11_legacy_ai_response_and_unreachable_fallback(
    client: TestClient, analyst_headers: dict, monkeypatch
) -> None:
    monkeypatch.setenv("AI_SERVICE_URL", "http://ai.test:8001")
    get_settings.cache_clear()

    # 1. Ancien contrat AI : uniquement anomaly_score
    monkeypatch.setattr(
        correlation_service.httpx,
        "post",
        lambda _url, **_kwargs: _DummyResponse({"anomaly_score": 0.64}),
    )
    legacy = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "suricata",
            "horodatage": datetime.now(timezone.utc).isoformat(),
            "ressource_concernee": "fw-01",
            "type_evenement": "port_scan",
            "criticite": "moyenne",
            "donnees_brutes": {"src_ip": "203.0.113.10"},
        },
    )
    assert legacy.status_code == 201
    legacy_detail = client.get(f"/api/ui/incidents/{legacy.json()['incident_id']}", headers=analyst_headers).json()
    assert legacy_detail["anomaly_score"] == 64
    assert legacy_detail["anomaly_factors"] == []
    assert "64/100" in legacy_detail["anomaly_explanation"]

    # 2. Service IA indisponible -> dégradation gracieuse
    def _failing_post(_url: str, **_kwargs):
        raise httpx.ConnectError("Service IA hors ligne")

    monkeypatch.setattr(correlation_service.httpx, "post", _failing_post)
    fallback = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "wazuh",
            "horodatage": datetime.now(timezone.utc).isoformat(),
            "ressource_concernee": "poste-99",
            "type_evenement": "failed_login",
            "criticite": "info",
            "donnees_brutes": {},
        },
    )
    assert fallback.status_code == 201
    assert fallback.json()["alert"]["ai_anomaly_score"] is None
    fb_detail = client.get(f"/api/ui/incidents/{fallback.json()['incident_id']}", headers=analyst_headers).json()
    assert fb_detail["anomaly_score"] == 0
    assert fb_detail["anomaly_factors"] == []


def test_t11_alembic_upgrade_head_adds_ai_columns(tmp_path: Path, monkeypatch) -> None:
    db_file = tmp_path / "alembic_test.db"
    db_url = f"sqlite:///{db_file}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    get_settings.cache_clear()

    backend_dir = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(db_url)
    cols = {col["name"] for col in inspect(engine).get_columns("alerts")}
    engine.dispose()
    assert {"ai_anomaly_score", "ai_factors", "ai_explanation"}.issubset(cols)


def test_t11_end_to_end_backend_calls_real_ai_service(
    client: TestClient, analyst_headers: dict, monkeypatch
) -> None:
    ai_root = Path(__file__).resolve().parents[2] / "ai"
    saved_app_modules = {k: v for k, v in sys.modules.items() if k == "app" or k.startswith("app.")}
    for k in list(saved_app_modules):
        sys.modules.pop(k, None)
    sys.path.insert(0, str(ai_root))
    try:
        from app.baseline import BaselineStore  # type: ignore[import-not-found]
        from app.main import create_app as create_ai_app  # type: ignore[import-not-found]

        ai_client = TestClient(create_ai_app(store=BaselineStore(database_url="")))
    finally:
        for k in [k for k in sys.modules if k == "app" or k.startswith("app.")]:
            sys.modules.pop(k, None)
        sys.modules.update(saved_app_modules)
        if str(ai_root) in sys.path:
            sys.path.remove(str(ai_root))

    monkeypatch.setenv("AI_SERVICE_URL", "http://ai.local:8001")
    get_settings.cache_clear()

    def _bridge_post(url: str, *, json: dict, **_kwargs):
        assert url.endswith("/score")
        resp = ai_client.post("/score", json=json)
        return _DummyResponse(resp.json())

    monkeypatch.setattr(correlation_service.httpx, "post", _bridge_post)

    res = client.post(
        "/api/v1/alerts",
        headers=analyst_headers,
        json={
            "source": "suricata",
            "horodatage": datetime.now(timezone.utc).isoformat(),
            "ressource_concernee": "poste-07",
            "type_evenement": "c2_communication",
            "criticite": "critique",
            "donnees_brutes": {
                "src_ip": "10.20.7.17",
                "dest_ip": "198.51.100.44",
                "mitre_techniques": ["T1071.001"],
            },
        },
    )
    assert res.status_code == 201, res.text
    detail = client.get(f"/api/ui/incidents/{res.json()['incident_id']}", headers=analyst_headers).json()
    assert detail["anomaly_score"] >= 70
    assert detail["anomaly_band"] in {"moderate", "high"}
    assert len(detail["anomaly_factors"]) >= 3
    assert sum(f["contribution"] for f in detail["anomaly_factors"]) == 100
    assert "Recommandation :" in detail["anomaly_explanation"]
    assert "Isoler poste-07" in detail["anomaly_explanation"]
