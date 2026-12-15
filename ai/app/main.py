from fastapi import FastAPI

from app.baseline import BaselineStore
from app.config import get_settings
from app.schemas import HealthResponse, ScoreRequest, ScoreResponse
from app.scorer import HybridAnomalyScorer, iforest_is_available


def create_app(*, store: BaselineStore | None = None, scorer: HybridAnomalyScorer | None = None) -> FastAPI:
    settings = get_settings()

    active_store = store or BaselineStore(
        database_url=settings.DATABASE_URL,
        lookback_days=settings.BASELINE_LOOKBACK_DAYS,
        max_alerts=settings.BASELINE_MAX_ALERTS,
        cache_ttl_seconds=settings.BASELINE_CACHE_TTL_SECONDS,
    )
    active_scorer = scorer or HybridAnomalyScorer(
        active_store,
        min_resource_history=settings.MIN_RESOURCE_HISTORY,
        if_min_samples=settings.IF_MIN_SAMPLES,
        if_contamination=settings.IF_CONTAMINATION,
        if_weight=settings.IF_WEIGHT,
        if_refit_interval_seconds=settings.IF_REFIT_INTERVAL_SECONDS,
    )

    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "Microservice IA ELQORIS : scoring hybride par baseline comportementale par ressource "
            "et IsolationForest en complément lorsque l'historique est suffisant."
        ),
    )

    @app.get("/health", response_model=HealthResponse, tags=["Système"])
    def health() -> HealthResponse:
        snapshots = active_store.get_snapshots()
        return HealthResponse(
            status="ok",
            service=settings.APP_NAME,
            version=settings.APP_VERSION,
            iforest_available=iforest_is_available(),
            database_configured=bool(settings.DATABASE_URL.strip()),
            baseline_alerts_count=len(snapshots),
        )

    @app.post("/score", response_model=ScoreResponse, tags=["Scoring IA"])
    def score_alert(payload: ScoreRequest) -> ScoreResponse:
        return active_scorer.score(payload)

    return app


app = create_app()
