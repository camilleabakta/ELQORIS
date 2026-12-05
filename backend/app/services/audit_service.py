from typing import Any

from sqlalchemy.orm import Session

from app.core.enums import AuditResult
from app.models.audit import AuditLog
from app.models.user import User


def record_audit(
    db: Session,
    *,
    action: str,
    resource_type: str,
    result: AuditResult | str = AuditResult.SUCCES,
    resource_id: str | None = None,
    actor: User | None = None,
    actor_label: str | None = None,
    details: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    """Enregistre une trace dans le journal d'audit (qui, quoi, quand, résultat)."""
    result_value = result.value if isinstance(result, AuditResult) else str(result)
    entry = AuditLog(
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else actor_label,
        actor_role=actor.role if actor else ("systeme" if actor_label is None else "sonde"),
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        result=result_value,
        details=details or {},
        ip_address=ip_address,
    )
    db.add(entry)
    return entry
