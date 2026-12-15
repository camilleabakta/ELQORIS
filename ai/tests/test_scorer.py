from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from app.baseline import AlertSnapshot, BaselineStore  # noqa: E402
from app.main import create_app  # noqa: E402
from app.schemas import ScoreRequest  # noqa: E402
import app.scorer as scorer_module  # noqa: E402
from app.scorer import HybridAnomalyScorer  # noqa: E402


def _make_baseline_alerts(count: int = 12) -> list[AlertSnapshot]:
    base_day = datetime(2026, 12, 10, 10, 0, tzinfo=timezone.utc)
    return [
        AlertSnapshot(
            source="wazuh",
            horodatage=base_day + timedelta(hours=(i % 6), days=i // 6),
            ressource_concernee="srv-web-01",
            type_evenement="failed_login",
            criticite="info",
            donnees_brutes={"src_ip": "10.20.1.10", "user": "svc-app"},
        )
        for i in range(count)
    ]


def test_health_and_cold_start_scoring() -> None:
    store = BaselineStore(database_url="")
    app = create_app(store=store)
    client = TestClient(app)

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    benign = client.post(
        "/score",
        json={
            "source": "wazuh",
            "horodatage": "2026-12-15T14:00:00Z",
            "ressource_concernee": "poste-01",
            "type_evenement": "failed_login",
            "criticite": "info",
            "donnees_brutes": {"src_ip": "10.20.1.15"},
        },
    )
    assert benign.status_code == 200
    b_body = benign.json()
    assert 0.0 <= b_body["anomaly_score"] <= 0.35
    assert b_body["model_mode"] == "baseline_only"
    assert sum(f["contribution"] for f in b_body["factors"]) == 100

    critical = client.post(
        "/score",
        json={
            "source": "suricata",
            "horodatage": "2026-12-15T03:00:00Z",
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
    assert critical.status_code == 200
    c_body = critical.json()
    assert c_body["anomaly_score"] > b_body["anomaly_score"]
    assert c_body["anomaly_score"] >= 0.75
    assert len(c_body["factors"]) >= 3
    assert sum(f["contribution"] for f in c_body["factors"]) == 100
    assert "Isoler poste-07" in c_body["remediation"]


def test_baseline_deviations_hydra_and_nmap_scenarios() -> None:
    store = BaselineStore(database_url="")
    for snap in _make_baseline_alerts(12):
        store.record_scored(snap)

    scorer = HybridAnomalyScorer(store, min_resource_history=3, if_min_samples=200)

    # Événement nominal proche de la baseline
    nominal = scorer.score(
        ScoreRequest(
            source="wazuh",
            horodatage=datetime(2026, 12, 15, 11, 0, tzinfo=timezone.utc),
            ressource_concernee="srv-web-01",
            type_evenement="failed_login",
            criticite="info",
            donnees_brutes={"src_ip": "10.20.1.10"},
        )
    )
    assert nominal.anomaly_score < 0.30

    # Scénario Hydra : rafale SSH depuis une IP externe inédite en pleine nuit
    last_hydra = None
    for idx in range(5):
        last_hydra = scorer.score(
            ScoreRequest(
                source="wazuh",
                horodatage=datetime(2026, 12, 15, 3, 10, idx * 5, tzinfo=timezone.utc),
                ressource_concernee="srv-web-01",
                type_evenement="ssh_brute_force",
                criticite="haute",
                donnees_brutes={"src_ip": "185.220.101.45", "attempts": 18},
            )
        )
    assert last_hydra is not None
    assert last_hydra.anomaly_score >= 0.80
    labels = [f.label for f in last_hydra.factors]
    assert any("IP source" in lbl for lbl in labels)
    assert any("Volume" in lbl for lbl in labels)
    assert any("heures habituelles" in lbl for lbl in labels)
    assert sum(f.contribution for f in last_hydra.factors) == 100

    # Scénario Nmap : scan de ports depuis une IP jamais vue
    nmap = scorer.score(
        ScoreRequest(
            source="suricata",
            horodatage=datetime(2026, 12, 15, 14, 20, tzinfo=timezone.utc),
            ressource_concernee="srv-web-01",
            type_evenement="port_scan",
            criticite="moyenne",
            donnees_brutes={"src_ip": "203.0.113.77"},
        )
    )
    assert nmap.anomaly_score >= 0.65
    assert any("Type d'événement" in f.label for f in nmap.factors)


def test_store_reads_alerts_table_from_sql_database(tmp_path: Path) -> None:
    db_path = tmp_path / "ai_baseline.db"
    db_url = f"sqlite:///{db_path}"
    engine = create_engine(db_url, future=True)
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE alerts (
                    id TEXT PRIMARY KEY,
                    source TEXT NOT NULL,
                    horodatage TIMESTAMP NOT NULL,
                    ressource_concernee TEXT NOT NULL,
                    type_evenement TEXT NOT NULL,
                    criticite TEXT NOT NULL,
                    donnees_brutes TEXT NOT NULL
                )
                """
            )
        )
        for i in range(4):
            conn.execute(
                text(
                    """
                    INSERT INTO alerts (id, source, horodatage, ressource_concernee, type_evenement, criticite, donnees_brutes)
                    VALUES (:id, 'wazuh', :ts, 'dc-01', 'failed_login', 'faible', '{"src_ip": "10.20.1.5"}')
                    """
                ),
                {"id": f"a-{i}", "ts": datetime(2026, 12, 14, 10 + i, 0, tzinfo=timezone.utc)},
            )
    engine.dispose()

    store = BaselineStore(database_url=db_url, cache_ttl_seconds=0.0)
    snapshots = store.get_snapshots(force_refresh=True)
    assert len(snapshots) == 4
    assert snapshots[0].ressource_concernee == "dc-01"


def test_hybrid_iforest_mode_when_enough_samples(monkeypatch) -> None:
    store = BaselineStore(database_url="")
    for i in range(30):
        store.record_scored(
            AlertSnapshot(
                source="wazuh",
                horodatage=datetime(2026, 12, 1 + (i % 10), 9 + (i % 8), 0, tzinfo=timezone.utc),
                ressource_concernee="srv-app-01",
                type_evenement="failed_login",
                criticite="info",
                donnees_brutes={"src_ip": "10.20.3.10"},
            )
        )

    if not scorer_module.iforest_is_available():
        class _FakeArray(list):
            pass

        class _FakeNp:
            @staticmethod
            def asarray(data, dtype=float):
                return _FakeArray(data)

        class _FakeIF:
            def __init__(self, **_kwargs):
                pass

            def fit(self, _x):
                return self

            def decision_function(self, x):
                # Simule une détection atypique (< 0) sur des IP externes ou criticité haute
                return [-0.25 if row[3] > 0.5 else 0.15 for row in x]

        monkeypatch.setattr(scorer_module, "np", _FakeNp)
        monkeypatch.setattr(scorer_module, "IsolationForest", _FakeIF)

    scorer = HybridAnomalyScorer(store, min_resource_history=3, if_min_samples=25)
    res = scorer.score(
        ScoreRequest(
            source="suricata",
            horodatage=datetime(2026, 12, 15, 2, 0, tzinfo=timezone.utc),
            ressource_concernee="srv-app-01",
            type_evenement="c2_communication",
            criticite="critique",
            donnees_brutes={"src_ip": "198.51.100.88", "mitre_techniques": ["T1071.001"]},
        )
    )
    assert res.model_mode == "hybrid_baseline_iforest"
    assert res.baseline_alerts_count == 30
    assert 0.0 <= res.anomaly_score <= 1.0
