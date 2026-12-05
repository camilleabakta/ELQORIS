from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import AlertSource, RiskLevel, Severity


class PolicyCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=150)
    description: str = Field(default="", max_length=1000)
    is_active: bool = True
    priority: int = Field(default=100, ge=1, le=10000)
    match_source: AlertSource | None = None
    match_event_type: str | None = Field(default=None, max_length=120)
    min_criticite: Severity = Severity.MOYENNE
    action_type: str = Field(..., min_length=2, max_length=120)
    shuffle_workflow_id: str = Field(..., min_length=2, max_length=120)
    risk_level: RiskLevel = RiskLevel.MOYEN
    requires_approval: bool = False
    verification_check: str = Field(default="confirm_remediation_effect", max_length=255)


class PolicyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=150)
    description: str | None = Field(default=None, max_length=1000)
    is_active: bool | None = None
    priority: int | None = Field(default=None, ge=1, le=10000)
    match_source: AlertSource | None = None
    match_event_type: str | None = Field(default=None, max_length=120)
    min_criticite: Severity | None = None
    action_type: str | None = Field(default=None, min_length=2, max_length=120)
    shuffle_workflow_id: str | None = Field(default=None, min_length=2, max_length=120)
    risk_level: RiskLevel | None = None
    requires_approval: bool | None = None
    verification_check: str | None = Field(default=None, max_length=255)


class PolicyRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str
    is_active: bool
    priority: int
    match_source: str | None
    match_event_type: str | None
    min_criticite: Severity
    action_type: str
    shuffle_workflow_id: str
    risk_level: RiskLevel
    requires_approval: bool
    verification_check: str
    created_at: datetime
    updated_at: datetime


class PolicyEvaluationResult(BaseModel):
    incident_id: str
    matched_policies: list[str]
    approvals_created: list[str]
    executions_triggered: list[str]
    incident_status: str
