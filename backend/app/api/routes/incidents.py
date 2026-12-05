from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import IncidentStatus, Severity
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.incident import (
    IncidentDetail,
    IncidentHistoryRead,
    IncidentListResponse,
    IncidentStatsResponse,
    IncidentSummary,
    IncidentUpdate,
)
from app.schemas.policy import PolicyEvaluationResult
from app.services.incident_service import (
    get_incident_detail,
    get_incident_stats,
    list_incidents,
    update_incident,
)
from app.services.policy_engine import evaluate_policies_for_incident

router = APIRouter(prefix="/incidents", tags=["Incidents (B5)"])


@router.get("/stats", response_model=IncidentStatsResponse, summary="Compteurs de supervision des incidents")
def incident_stats(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> IncidentStatsResponse:
    return get_incident_stats(db)


@router.get("", response_model=IncidentListResponse, summary="Lister, filtrer et trier les incidents")
def get_incidents(
    status: IncidentStatus | None = None,
    criticite: Severity | None = None,
    ressource: str | None = None,
    assigned_to_id: str | None = None,
    search: str | None = None,
    sort_by: str = Query(default="created_at", pattern="^(created_at|updated_at|criticite|alert_count|status)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> IncidentListResponse:
    items, total = list_incidents(
        db,
        status_filter=status,
        criticite_filter=criticite,
        ressource=ressource,
        assigned_to_id=assigned_to_id,
        search=search,
        sort_by=sort_by,
        sort_order=sort_order,
        limit=limit,
        offset=offset,
    )
    return IncidentListResponse(
        items=[IncidentSummary.model_validate(item) for item in items],
        total=total,
    )


@router.get("/{incident_id}", response_model=IncidentDetail, summary="Détail complet d'un incident")
def get_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> IncidentDetail:
    incident = get_incident_detail(db, incident_id)
    return IncidentDetail.model_validate(incident)


@router.patch("/{incident_id}", response_model=IncidentDetail, summary="Mettre à jour statut, affectation ou criticité")
def patch_incident(
    incident_id: str,
    payload: IncidentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> IncidentDetail:
    incident = update_incident(db, incident_id=incident_id, payload=payload, actor=current_user)
    db.commit()
    return IncidentDetail.model_validate(incident)


@router.get("/{incident_id}/history", response_model=list[IncidentHistoryRead], summary="Historique d'un incident")
def get_incident_history(
    incident_id: str,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[IncidentHistoryRead]:
    incident = get_incident_detail(db, incident_id)
    return [IncidentHistoryRead.model_validate(h) for h in incident.history]


@router.post(
    "/{incident_id}/evaluate-policies",
    response_model=PolicyEvaluationResult,
    summary="Évaluer manuellement les politiques de réponse sur un incident",
)
def evaluate_incident_policies(
    incident_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> PolicyEvaluationResult:
    incident = get_incident_detail(db, incident_id)
    first_source = incident.alerts[0].source if incident.alerts else None
    result = evaluate_policies_for_incident(db, incident=incident, source=first_source, actor=current_user)
    db.commit()
    db.refresh(incident)
    return PolicyEvaluationResult(
        incident_id=incident.id,
        matched_policies=result["matched_policies"],
        approvals_created=result["approvals_created"],
        executions_triggered=result["executions_triggered"],
        incident_status=incident.status,
    )
