from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import ApprovalStatus, RiskLevel


class ApprovalDecisionRequest(BaseModel):
    comment: str = Field(..., min_length=3, max_length=1000, description="Justification obligatoire de la décision")


class ApprovalRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    policy_id: str | None = None
    requested_by_id: str | None = None
    action_type: str
    risk_level: RiskLevel
    justification_demande: str
    status: ApprovalStatus
    decided_by_id: str | None = None
    decision_comment: str | None = None
    decided_at: datetime | None = None
    created_at: datetime


class ApprovalActionResponse(BaseModel):
    approval: ApprovalRead
    incident_status: str
    shuffle_execution_id: str | None = None
