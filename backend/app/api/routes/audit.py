from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import AuditResult
from app.core.security import get_current_user
from app.models.audit import AuditLog
from app.models.user import User
from app.schemas.audit import AuditListResponse, AuditLogRead

router = APIRouter(prefix="/audit", tags=["Journal d'audit (B9)"])


@router.get("", response_model=AuditListResponse, summary="Consulter le journal d'audit (qui, quoi, quand, résultat)")
def list_audit_logs(
    action: str | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
    actor_id: str | None = None,
    result: AuditResult | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> AuditListResponse:
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action.ilike(f"%{action}%"))
    if resource_type:
        stmt = stmt.where(AuditLog.resource_type == resource_type)
    if resource_id:
        stmt = stmt.where(AuditLog.resource_id == resource_id)
    if actor_id:
        stmt = stmt.where(AuditLog.actor_id == actor_id)
    if result:
        stmt = stmt.where(AuditLog.result == result.value)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(AuditLog.created_at.desc()).offset(offset).limit(limit)).all()
    return AuditListResponse(
        items=[AuditLogRead.model_validate(row) for row in rows],
        total=total,
    )
