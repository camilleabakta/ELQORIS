from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration centralisée du backend ELQORIS."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ELQORIS Core API"
    APP_VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"
    # Vue de l'API adaptée au contrat de l'interface web (frontend/openapi.json)
    API_UI_PREFIX: str = "/api/ui"
    DEBUG: bool = False

    # Base de données
    DATABASE_URL: str = "sqlite:///./elqoris_dev.db"

    # Authentification JWT (B2)
    JWT_SECRET_KEY: str = "elqoris-dev-secret-key-change-in-production-32chars"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    # Corrélation d'alertes (B4)
    CORRELATION_WINDOW_MINUTES: int = 30

    # Approbation (B7)
    ALLOW_SELF_APPROVAL: bool = False

    # Intégration Shuffle (B8)
    SHUFFLE_MODE: str = "mock"  # "mock" ou "http"
    SHUFFLE_BASE_URL: str = "http://localhost:5001"
    SHUFFLE_API_KEY: str = ""
    SHUFFLE_WEBHOOK_SECRET: str = "elqoris-shuffle-webhook-secret"
    SHUFFLE_TIMEOUT_SECONDS: float = 10.0

    # Clé API optionnelle pour sondes externes (Wazuh/Suricata)
    INGEST_API_KEY: str = "elqoris-ingest-key"

    # Microservice IA (F7)
    AI_SERVICE_URL: str = ""
    AI_TIMEOUT_SECONDS: float = 2.0

    # CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
