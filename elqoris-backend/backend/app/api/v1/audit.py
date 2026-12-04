from app.api.ids import operation_id
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models import AuditLog
from app.models.enums import Role

router = APIRouter(generate_unique_id_function=operation_id, prefix="/audit", tags=["audit"], dependencies=[Depends(require_roles(Role.admin.value))])


@router.get("")
def list_audit(db: Session = Depends(get_db), limit: int = Query(100, le=1000), offset: int = 0):
    rows = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).offset(offset))
    return [{"id": r.id, "actor_id": r.actor_id, "action": r.action, "entity_type": r.entity_type,
             "entity_id": r.entity_id, "result": r.result, "details": r.details,
             "created_at": r.created_at} for r in rows]
