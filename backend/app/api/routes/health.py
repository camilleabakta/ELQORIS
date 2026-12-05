from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.enums import (
    AlertSource,
    ApprovalStatus,
    ExecutionStatus,
    IncidentStatus,
    RiskLevel,
    Severity,
    UserRole,
)

router = APIRouter(tags=["Santé & Référentiels"])


@router.get("/health", summary="Vérifier l'état de l'API et de la base PostgreSQL")
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    settings = get_settings()
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "database": "ok",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
    }


@router.get("/api/v1/meta", summary="Référentiels métier ELQORIS (statuts, rôles, criticités)")
def get_metadata() -> dict[str, list[str]]:
    return {
        "roles": [r.value for r in UserRole],
        "incident_statuses": [s.value for s in IncidentStatus],
        "severities": [c.value for c in Severity],
        "alert_sources": [src.value for src in AlertSource],
        "risk_levels": [rk.value for rk in RiskLevel],
        "approval_statuses": [a.value for a in ApprovalStatus],
        "execution_statuses": [e.value for e in ExecutionStatus],
    }
