from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import AlertSource, Severity
from app.core.security import get_current_user, get_ingest_actor
from app.models.alert import Alert
from app.models.user import User
from app.schemas.alert import (
    AlertIngestResult,
    AlertListResponse,
    AlertRead,
    NormalizedAlertCreate,
)
from app.services.correlation_service import ingest_and_correlate_alert

router = APIRouter(prefix="/alerts", tags=["Alertes & Corrélation (B3-B4)"])


@router.post(
    "",
    response_model=AlertIngestResult,
    status_code=status.HTTP_201_CREATED,
    summary="Ingérer une alerte normalisée et la corréler automatiquement",
)
def ingest_alert(
    payload: NormalizedAlertCreate,
    evaluate_policies: bool = Query(default=True, description="Évaluer automatiquement les politiques de réponse"),
    db: Session = Depends(get_db),
    actor: User | None = Depends(get_ingest_actor),
) -> AlertIngestResult:
    result = ingest_and_correlate_alert(
        db,
        payload=payload,
        actor=actor,
        evaluate_policies=evaluate_policies,
    )
    db.commit()
    return result


@router.post(
    "/batch",
    response_model=list[AlertIngestResult],
    status_code=status.HTTP_201_CREATED,
    summary="Ingérer un lot d'alertes normalisées",
)
def ingest_alerts_batch(
    payloads: list[NormalizedAlertCreate],
    evaluate_policies: bool = Query(default=True),
    db: Session = Depends(get_db),
    actor: User | None = Depends(get_ingest_actor),
) -> list[AlertIngestResult]:
    results = [
        ingest_and_correlate_alert(
            db,
            payload=item,
            actor=actor,
            evaluate_policies=evaluate_policies,
        )
        for item in payloads
    ]
    db.commit()
    return results


@router.get("", response_model=AlertListResponse, summary="Lister les alertes stockées")
def list_alerts(
    source: AlertSource | None = None,
    criticite: Severity | None = None,
    incident_id: str | None = None,
    ressource: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> AlertListResponse:
    stmt = select(Alert)
    if source:
        stmt = stmt.where(Alert.source == source.value)
    if criticite:
        stmt = stmt.where(Alert.criticite == criticite.value)
    if incident_id:
        stmt = stmt.where(Alert.incident_id == incident_id)
    if ressource:
        stmt = stmt.where(Alert.ressource_concernee.ilike(f"%{ressource}%"))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = db.scalars(stmt.order_by(Alert.horodatage.desc()).offset(offset).limit(limit)).all()
    return AlertListResponse(
        items=[AlertRead.model_validate(a) for a in items],
        total=total,
    )


@router.get("/{alert_id}", response_model=AlertRead, summary="Détail d'une alerte")
def get_alert(
    alert_id: str,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> AlertRead:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alerte introuvable.")
    return AlertRead.model_validate(alert)
