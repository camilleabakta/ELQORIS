from sqlalchemy.orm import Session

from app.models import AuditLog


def log(db: Session, action: str, entity_type: str, entity_id: int | None = None,
        actor_id: int | None = None, result: str = "success", details: dict | None = None) -> None:
    """Journal d'audit (B9). À appeler depuis chaque service/endpoint sensible. Pas de commit ici."""
    db.add(AuditLog(actor_id=actor_id, action=action, entity_type=entity_type,
                    entity_id=entity_id, result=result, details=details or {}))
