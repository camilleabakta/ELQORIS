from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict

from app.core.enums import AuditResult


class AuditLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    actor_id: str | None = None
    actor_email: str | None = None
    actor_role: str | None = None
    action: str
    resource_type: str
    resource_id: str | None = None
    result: AuditResult
    details: dict[str, Any]
    ip_address: str | None = None
    created_at: datetime


class AuditListResponse(BaseModel):
    items: list[AuditLogRead]
    total: int
