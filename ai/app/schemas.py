from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class ScoreRequest(BaseModel):
    """Alerte normalisée reçue depuis le backend ELQORIS."""

    model_config = ConfigDict(extra="ignore")

    source: str = Field(..., min_length=1)
    horodatage: datetime
    ressource_concernee: str = Field(..., min_length=1, max_length=255)
    type_evenement: str = Field(..., min_length=1, max_length=120)
    criticite: str = Field(..., min_length=1)
    donnees_brutes: dict[str, Any] = Field(default_factory=dict)


class AnomalyFactor(BaseModel):
    """Facteur d'écart à la baseline (et non valeur SHAP) affiché dans l'UI."""

    label: str
    contribution: int = Field(ge=0, le=100)


class ScoreResponse(BaseModel):
    """Réponse renvoyée au backend ELQORIS sur POST /score."""

    anomaly_score: float = Field(ge=0.0, le=1.0)
    factors: list[AnomalyFactor] = Field(default_factory=list)
    explanation: str
    remediation: str
    model_mode: Literal["baseline_only", "hybrid_baseline_iforest"]
    baseline_alerts_count: int = Field(ge=0)


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    iforest_available: bool
    database_configured: bool
    baseline_alerts_count: int
