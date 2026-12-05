from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.enums import (
    ALLOWED_INCIDENT_TRANSITIONS,
    ApprovalStatus,
    AuditResult,
    ExecutionStatus,
    IncidentStatus,
    SEVERITY_RANK,
    Severity,
)
from app.models.approval import ApprovalRequest
from app.models.incident import Incident, IncidentHistory
from app.models.shuffle import ShuffleExecution
from app.models.user import User
from app.schemas.incident import IncidentStatsResponse, IncidentUpdate
from app.services.audit_service import record_audit


def list_incidents(
    db: Session,
    *,
    status_filter: IncidentStatus | None = None,
    criticite_filter: Severity | None = None,
    ressource: str | None = None,
    assigned_to_id: str | None = None,
    search: str | None = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Incident], int]:
    """Liste filtrée, triée et paginée des incidents (B5)."""
    stmt = select(Incident).options(selectinload(Incident.assigned_to))

    if status_filter:
        stmt = stmt.where(Incident.status == status_filter.value)
    if criticite_filter:
        stmt = stmt.where(Incident.criticite == criticite_filter.value)
    if ressource:
        stmt = stmt.where(Incident.ressource_concernee.ilike(f"%{ressource}%"))
    if assigned_to_id:
        stmt = stmt.where(Incident.assigned_to_id == assigned_to_id)
    if search:
        pattern = f"%{search}%"
        stmt = stmt.where(
            or_(
                Incident.title.ilike(pattern),
                Incident.description.ilike(pattern),
                Incident.ressource_concernee.ilike(pattern),
                Incident.type_evenement.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    if sort_by == "criticite":
        items = list(db.scalars(stmt).all())
        items.sort(
            key=lambda inc: SEVERITY_RANK.get(inc.criticite, 0),
            reverse=(sort_order.lower() == "desc"),
        )
        return items[offset : offset + limit], total

    sort_col_map = {
        "created_at": Incident.created_at,
        "updated_at": Incident.updated_at,
        "alert_count": Incident.alert_count,
        "status": Incident.status,
    }
    sort_col = sort_col_map.get(sort_by, Incident.created_at)
    stmt = stmt.order_by(sort_col.asc() if sort_order.lower() == "asc" else sort_col.desc())
    stmt = stmt.offset(offset).limit(limit)
    return list(db.scalars(stmt).all()), total


def get_incident_detail(db: Session, incident_id: str) -> Incident:
    incident = db.scalar(
        select(Incident)
        .options(
            selectinload(Incident.assigned_to),
            selectinload(Incident.alerts),
            selectinload(Incident.history),
        )
        .where(Incident.id == incident_id)
    )
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident introuvable.")
    return incident


def _validate_closure_prerequisites(db: Session, incident: Incident, actor: User) -> None:
    """Vérifie avant clôture qu'aucune approbation n'est en suspens et que l'effet Shuffle est vérifié (B8)."""
    pending_approvals = db.scalar(
        select(func.count()).select_from(ApprovalRequest).where(
            ApprovalRequest.incident_id == incident.id,
            ApprovalRequest.status == ApprovalStatus.EN_ATTENTE.value,
        )
    ) or 0
    if pending_approvals > 0:
        record_audit(
            db,
            action="incident.close_blocked",
            resource_type="incident",
            resource_id=incident.id,
            result=AuditResult.REFUSE,
            actor=actor,
            details={"reason": "approbations_en_attente", "count": pending_approvals},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Clôture impossible : au moins une demande d'approbation est encore en attente.",
        )

    executions = db.scalars(
        select(ShuffleExecution).where(ShuffleExecution.incident_id == incident.id)
    ).all()
    if executions:
        has_verified = any(exe.effect_verified and exe.status == ExecutionStatus.VERIFIE.value for exe in executions)
        if not has_verified:
            record_audit(
                db,
                action="incident.close_blocked",
                resource_type="incident",
                resource_id=incident.id,
                result=AuditResult.REFUSE,
                actor=actor,
                details={
                    "reason": "effet_shuffle_non_verifie",
                    "execution_ids": [exe.id for exe in executions],
                },
            )
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Clôture impossible : l'effet de la remédiation Shuffle doit être vérifié avant clôture.",
            )


def update_incident(
    db: Session,
    *,
    incident_id: str,
    payload: IncidentUpdate,
    actor: User,
) -> Incident:
    """Met à jour le statut, l'affectation ou la criticité d'un incident avec historique et audit (B5)."""
    incident = get_incident_detail(db, incident_id)
    changes: list[str] = []
    old_status = incident.status

    if payload.title is not None and payload.title != incident.title:
        incident.title = payload.title
        changes.append("titre modifié")

    if payload.description is not None and payload.description != incident.description:
        incident.description = payload.description
        changes.append("description modifiée")

    if payload.criticite is not None and payload.criticite.value != incident.criticite:
        old_crit = incident.criticite
        incident.criticite = payload.criticite.value
        changes.append(f"criticité : {old_crit} -> {incident.criticite}")

    if payload.unassign:
        if incident.assigned_to_id is not None:
            incident.assigned_to_id = None
            changes.append("désaffecté")
    elif payload.assigned_to_id is not None and payload.assigned_to_id != incident.assigned_to_id:
        assignee = db.get(User, payload.assigned_to_id)
        if assignee is None or not assignee.is_active:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Utilisateur affecté introuvable.")
        incident.assigned_to_id = assignee.id
        changes.append(f"affecté à {assignee.username}")

    if payload.status is not None and payload.status.value != incident.status:
        new_status = payload.status.value
        allowed = ALLOWED_INCIDENT_TRANSITIONS.get(incident.status, set())
        if new_status not in allowed:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Transition de statut invalide : '{incident.status}' -> '{new_status}'.",
            )
        if new_status == IncidentStatus.CLOS.value:
            _validate_closure_prerequisites(db, incident, actor)
            incident.closed_at = datetime.now(timezone.utc)
        elif old_status == IncidentStatus.CLOS.value:
            incident.closed_at = None

        incident.status = new_status
        changes.append(f"statut : {old_status} -> {new_status}")

    if changes:
        incident.updated_at = datetime.now(timezone.utc)
        summary = "; ".join(changes)
        db.add(
            IncidentHistory(
                incident_id=incident.id,
                actor_id=actor.id,
                from_status=old_status,
                to_status=incident.status,
                comment=f"{payload.comment} ({summary})",
            )
        )
        record_audit(
            db,
            action="incident.updated",
            resource_type="incident",
            resource_id=incident.id,
            result=AuditResult.SUCCES,
            actor=actor,
            details={"changes": changes, "comment": payload.comment},
        )

    db.flush()
    return get_incident_detail(db, incident.id)


def get_incident_stats(db: Session) -> IncidentStatsResponse:
    """Calcule les compteurs agrégés pour le tableau de bord de supervision (F6)."""
    total = db.scalar(select(func.count()).select_from(Incident)) or 0

    by_status = {s.value: 0 for s in IncidentStatus}
    for status_val, cnt in db.execute(select(Incident.status, func.count()).group_by(Incident.status)).all():
        by_status[status_val] = cnt

    by_criticite = {c.value: 0 for c in Severity}
    for crit_val, cnt in db.execute(select(Incident.criticite, func.count()).group_by(Incident.criticite)).all():
        by_criticite[crit_val] = cnt

    pending_approvals = db.scalar(
        select(func.count()).select_from(ApprovalRequest).where(
            ApprovalRequest.status == ApprovalStatus.EN_ATTENTE.value
        )
    ) or 0

    unverified_executions = db.scalar(
        select(func.count()).select_from(ShuffleExecution).where(
            ShuffleExecution.effect_verified.is_(False)
        )
    ) or 0

    return IncidentStatsResponse(
        total=total,
        by_status=by_status,
        by_criticite=by_criticite,
        pending_approvals=pending_approvals,
        unverified_executions=unverified_executions,
    )
