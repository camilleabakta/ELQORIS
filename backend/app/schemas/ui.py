"""Schémas du contrat d'interface attendu par le frontend (frontend/openapi.json).

Ces modèles reflètent exactement ce que consomme l'interface React (noms de champs et valeurs
en anglais). Ils ne remplacent pas l'API métier /api/v1 : ils en sont une vue adaptée.
"""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

UISeverity = Literal["critical", "high", "medium", "low", "info"]
UIIncidentStatus = Literal["new", "qualified", "pending_approval", "in_progress", "resolved", "closed"]
UIAlertSource = Literal["wazuh", "suricata"]
UIAnomalyBand = Literal["low", "moderate", "high"]
UIRole = Literal["admin", "analyst"]
UIRiskLevel = Literal["low", "medium", "high"]
UIApprovalStatus = Literal["pending", "approved", "refused"]
UIActionType = Literal["qualify", "assign", "launch_response", "resolve", "close"]


class UIUser(BaseModel):
    username: str
    display_name: str
    role: UIRole


class UILoginRequest(BaseModel):
    username: str
    password: str


class UILoginResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UIUser


class UIIncident(BaseModel):
    id: str
    title: str
    severity: UISeverity
    status: UIIncidentStatus
    source: UIAlertSource
    resource: str
    anomaly_score: int = Field(ge=0, le=100)
    alert_count: int
    assignee: str | None = None
    mitre_techniques: list[str] = Field(default_factory=list)
    created_at: datetime
    anomaly_band: UIAnomalyBand


class UIAllowedAction(BaseModel):
    action: UIActionType
    requires_approval: bool


class UIAnomalyFactor(BaseModel):
    label: str
    contribution: int = Field(ge=0, le=100)


class UIIoc(BaseModel):
    type: Literal["ip", "domain", "sha256"]
    value: str


class UIResourceContext(BaseModel):
    host: str
    ip: str | None = None
    os: str | None = None
    user: str | None = None
    iocs: list[UIIoc] = Field(default_factory=list)


class UITimelineEvent(BaseModel):
    id: str
    timestamp: datetime
    title: str
    kind: Literal["alert", "system", "analyst"]
    actor: str | None = None


class UIIncidentDetail(UIIncident):
    allowed_actions: list[UIAllowedAction]
    assignable_to: list[str]
    anomaly_factors: list[UIAnomalyFactor]
    resource_context: UIResourceContext
    timeline: list[UITimelineEvent]
    anomaly_explanation: str


class UIIncidentActionRequest(BaseModel):
    action: UIActionType
    assignee: str | None = None


class UIIncidentPage(BaseModel):
    items: list[UIIncident]
    total: int
    page: int
    page_size: int


class UIAlert(BaseModel):
    id: str
    source: UIAlertSource
    timestamp: datetime
    event_type: str
    severity: UISeverity
    resource: str
    anomaly_band: UIAnomalyBand
    anomaly_score: int = Field(ge=0, le=100)


class UIAuditEntry(BaseModel):
    id: str
    actor: str
    action: str
    timestamp: datetime
    result: Literal["success", "failure", "pending"]


class UIApprovalRequest(BaseModel):
    id: str
    action: str
    target: str
    incident_id: str
    incident_title: str
    severity: UISeverity
    risk_level: UIRiskLevel
    requested_by: str
    requested_at: datetime
    anomaly_score: int = Field(ge=0, le=100)
    status: UIApprovalStatus
    justification: str | None = None
    anomaly_band: UIAnomalyBand


class UIApprovalDecisionRequest(BaseModel):
    decision: Literal["approve", "refuse"]
    justification: str = Field(min_length=1)


class UIApprovalDecisionResult(BaseModel):
    approval: UIApprovalRequest
    incident: UIIncident


class UISeverityCount(BaseModel):
    severity: UISeverity
    count: int


class UIStatusCount(BaseModel):
    status: UIIncidentStatus
    count: int


class UIDailyCount(BaseModel):
    date: date
    count: int


class UIResourceCount(BaseModel):
    resource: str
    count: int


class UIDashboardTotals(BaseModel):
    open: int
    critical: int
    pending_approval: int
    mttr_minutes: int | None = None
    avg_anomaly_score: int | None = None


class UIDashboardStats(BaseModel):
    days: int
    totals: UIDashboardTotals
    by_severity: list[UISeverityCount]
    by_status: list[UIStatusCount]
    timeline: list[UIDailyCount]
    top_resources: list[UIResourceCount]
    recent: list[UIIncident]
