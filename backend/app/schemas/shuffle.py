from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import ExecutionStatus


class ShuffleTriggerRequest(BaseModel):
    incident_id: str
    workflow_id: str = Field(..., min_length=2, max_length=120)
    policy_id: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class ShuffleCallbackRequest(BaseModel):
    execution_id: str | None = Field(default=None, description="ID interne ELQORIS de l'exécution")
    external_execution_id: str | None = Field(default=None, description="ID renvoyé par Shuffle")
    status: ExecutionStatus = ExecutionStatus.SUCCES
    result_payload: dict[str, Any] = Field(default_factory=dict)


class ShuffleVerifyRequest(BaseModel):
    passed: bool = Field(..., description="True si l'effet de remédiation est constaté")
    details: str = Field(..., min_length=3, max_length=1000, description="Preuve ou résultat du contrôle")


class ShuffleExecutionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    policy_id: str | None = None
    approval_request_id: str | None = None
    workflow_id: str
    external_execution_id: str | None = None
    payload: dict[str, Any]
    status: ExecutionStatus
    result_payload: dict[str, Any] | None = None
    effect_verified: bool
    verification_details: str | None = None
    triggered_by_id: str | None = None
    triggered_at: datetime
    completed_at: datetime | None = None
    verified_at: datetime | None = None
