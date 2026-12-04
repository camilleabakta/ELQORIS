from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    PROJECT_NAME: str = "ELQORIS Core"
    API_PREFIX: str = "/api/v1"
    DATABASE_URL: str = "postgresql+psycopg2://elqoris:elqoris@db:5432/elqoris"

    SECRET_KEY: str = "change-me"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    INGEST_API_KEY: str = "change-me-ingest"  # clé des sondes (Wazuh / Suricata)

    CORRELATION_WINDOW_MINUTES: int = 15
    SHUFFLE_URL: str = "http://shuffle:3001"
    SHUFFLE_API_KEY: str = ""
    AI_SERVICE_URL: str = "http://ai:8001"
    CORS_ORIGINS: str = "http://localhost:5173"


settings = Settings()
