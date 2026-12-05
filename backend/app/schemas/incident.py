from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import IncidentStatus, Severity
from app.schemas.alert import AlertRead
from app.schemas.auth import UserRead


class IncidentHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    actor_id: str | None = None
    from_status: str | None = None
    to_status: str
    comment: str
    created_at: datetime


class IncidentSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    description: str
    status: IncidentStatus
    criticite: Severity
    ressource_concernee: str
    type_evenement: str
    correlation_key: str
    alert_count: int
    ai_risk_summary: str | None = None
    verification_status: str
    assigned_to_id: str | None = None
    assigned_to: UserRead | None = None
    created_at: datetime
    updated_at: datetime
    closed_at: datetime | None = None


class IncidentDetail(IncidentSummary):
    alerts: list[AlertRead] = Field(default_factory=list)
    history: list[IncidentHistoryRead] = Field(default_factory=list)


class IncidentUpdate(BaseModel):
    """Mise à jour manuelle d'un incident (B5)."""

    status: IncidentStatus | None = None
    criticite: Severity | None = None
    assigned_to_id: str | None = Field(default=None, description="ID utilisateur ou null pour désaffecter")
    unassign: bool = Field(default=False, description="Mettre à true pour retirer l'affectation")
    title: str | None = Field(default=None, min_length=3, max_length=255)
    description: str | None = None
    comment: str = Field(default="Mise à jour de l'incident", max_length=1000)


class IncidentListResponse(BaseModel):
    items: list[IncidentSummary]
    total: int


class IncidentStatsResponse(BaseModel):
    """Compteurs de supervision pour le tableau de bord (F6)."""

    total: int
    by_status: dict[str, int]
    by_criticite: dict[str, int]
    pending_approvals: int
    unverified_executions: int
