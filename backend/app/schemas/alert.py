from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.enums import AlertSource, Severity


class NormalizedAlertCreate(BaseModel):
    """Format d'alerte normalisé ELQORIS (Phase 0 / B3)."""

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "source": "wazuh",
                "horodatage": "2026-12-05T10:15:00Z",
                "ressource_concernee": "srv-prod-01",
                "type_evenement": "ssh_brute_force",
                "criticite": "haute",
                "donnees_brutes": {
                    "src_ip": "185.220.101.45",
                    "dst_port": 22,
                    "rule_id": "5712",
                    "attempts": 18,
                },
            }
        },
    )

    source: AlertSource = Field(..., description="Sonde source : wazuh ou suricata")
    horodatage: datetime = Field(..., description="Horodatage ISO-8601 de l'alerte")
    ressource_concernee: str = Field(..., min_length=1, max_length=255, description="Actif ou IP ciblée")
    type_evenement: str = Field(..., min_length=1, max_length=120, description="Type d'événement normalisé")
    criticite: Severity = Field(..., description="Criticité normalisée")
    donnees_brutes: dict[str, Any] = Field(..., description="Données brutes de la sonde")

    @field_validator("ressource_concernee", "type_evenement")
    @classmethod
    def _strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Le champ ne peut pas être vide.")
        return cleaned


class AlertAIFactor(BaseModel):
    label: str
    contribution: int = Field(ge=0, le=100)


class AlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    source: AlertSource
    horodatage: datetime
    ressource_concernee: str
    type_evenement: str
    criticite: Severity
    donnees_brutes: dict[str, Any]
    correlation_key: str
    ai_anomaly_score: float | None = None
    ai_factors: list[AlertAIFactor] | None = None
    ai_explanation: str | None = None
    incident_id: str | None = None
    created_at: datetime


class AlertIngestResult(BaseModel):
    alert: AlertRead
    incident_id: str
    incident_created: bool
    incident_status: str
    matched_policies: list[str] = Field(default_factory=list)


class AlertListResponse(BaseModel):
    items: list[AlertRead]
    total: int
