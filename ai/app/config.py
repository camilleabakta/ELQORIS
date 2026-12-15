from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration du microservice IA ELQORIS."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ELQORIS AI Anomaly Scorer"
    APP_VERSION: str = "1.0.0"

    # Base PostgreSQL partagée avec le backend (lecture seule sur la table alerts).
    # Vide = fonctionnement autonome avec historique en mémoire.
    DATABASE_URL: str = ""

    # Fenêtre d'historique utilisée pour construire la baseline par ressource
    BASELINE_LOOKBACK_DAYS: int = 30
    BASELINE_MAX_ALERTS: int = 5000
    BASELINE_CACHE_TTL_SECONDS: float = 30.0
    MIN_RESOURCE_HISTORY: int = 3

    # IsolationForest en complément lorsque l'historique est suffisant
    IF_MIN_SAMPLES: int = 200
    IF_CONTAMINATION: float = 0.05
    IF_WEIGHT: float = 0.30
    IF_REFIT_INTERVAL_SECONDS: float = 300.0


@lru_cache
def get_settings() -> Settings:
    return Settings()
