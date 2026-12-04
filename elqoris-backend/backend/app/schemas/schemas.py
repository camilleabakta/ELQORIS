from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import AlertSource, IncidentStatus, Role, Severity


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---- auth / users
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = ""
    password: str = Field(min_length=8)
    role: Role = Role.analyst


class UserOut(ORM):
    id: int
    email: EmailStr
    full_name: str
    role: Role
    is_active: bool


# ---- alertes (format normalisé, cf. Phase 0)
class AlertIn(BaseModel):
    source: AlertSource
    timestamp: datetime
    resource: str = Field(min_length=1, max_length=255)
    event_type: str = Field(min_length=1, max_length=128)
    severity: Severity
    raw: dict = Field(default_factory=dict)


class AlertOut(ORM):
    id: int
    source: AlertSource
    timestamp: datetime
    resource: str
    event_type: str
    severity: Severity
    ai_score: float | None
    incident_id: int | None
    raw: dict


# ---- incidents
class IncidentEventOut(ORM):
    id: int
    kind: str
    actor_id: int | None
    details: dict
    created_at: datetime


class ActionOut(ORM):
    id: int
    incident_id: int
    action: str
    status: str
    justification: str | None
    decided_by: int | None
    shuffle_execution_id: str | None
    created_at: datetime


class ActionDetail(ActionOut):
    """Action enrichie pour l'écran d'approbation (F5)."""
    incident_title: str
    incident_severity: Severity
    incident_resource: str
    policy_name: str | None = None
    risk_level: str | None = None


class IncidentOut(ORM):
    id: int
    title: str
    status: IncidentStatus
    severity: Severity
    resource: str
    assignee_id: int | None
    created_at: datetime
    updated_at: datetime


class IncidentDetail(IncidentOut):
    alerts: list[AlertOut] = []
    events: list[IncidentEventOut] = []
    actions: list[ActionOut] = []


class IncidentUpdate(BaseModel):
    status: IncidentStatus | None = None
    assignee_id: int | None = None


# ---- politiques / approbations
class PolicyIn(BaseModel):
    name: str
    match: dict = Field(default_factory=dict)
    action: str
    workflow_id: str = ""
    risk_level: str = "medium"
    requires_approval: bool = True
    enabled: bool = True


class PolicyOut(PolicyIn, ORM):
    id: int


class Decision(BaseModel):
    justification: str = Field(min_length=3)
