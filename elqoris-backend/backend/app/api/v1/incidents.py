from app.api.ids import operation_id
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import Incident, IncidentEvent, User
from app.models.enums import SEVERITY_ORDER, ActionStatus, IncidentStatus as S
from app.schemas.schemas import IncidentDetail, IncidentOut, IncidentUpdate
from app.services import audit

router = APIRouter(generate_unique_id_function=operation_id, prefix="/incidents", tags=["incidents"])

# Transitions autorisées (Phase 0 : à valider ensemble)
TRANSITIONS = {
    S.new: {S.qualified, S.closed},
    S.qualified: {S.pending_approval, S.in_progress, S.resolved},
    S.pending_approval: {S.in_progress, S.qualified},
    S.in_progress: {S.resolved, S.pending_approval},
    S.resolved: {S.closed, S.in_progress},
    S.closed: set(),
}


@router.get("", response_model=list[IncidentOut])
def list_incidents(db: Session = Depends(get_db), _: User = Depends(get_current_user),
                   status: S | None = None, severity: str | None = None,
                   sort: str = Query("-created_at", pattern="^-?(created_at|severity|status)$"),
                   limit: int = Query(50, le=200), offset: int = 0):
    q = select(Incident).limit(limit).offset(offset)
    if status:
        q = q.where(Incident.status == status.value)
    if severity:
        q = q.where(Incident.severity == severity)
    # tri sémantique (et non alphabétique) : low < medium < high < critical, statuts dans l'ordre du cycle de vie
    col = {
        "severity": case(SEVERITY_ORDER, value=Incident.severity),
        "status": case({st.value: i for i, st in enumerate(S)}, value=Incident.status),
        "created_at": Incident.created_at,
    }[sort.lstrip("-")]
    q = q.order_by(col.desc() if sort.startswith("-") else col.asc())
    return db.scalars(q).all()


@router.get("/{incident_id}", response_model=IncidentDetail)
def get_incident(incident_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    inc = db.scalar(select(Incident).where(Incident.id == incident_id).options(
        selectinload(Incident.alerts), selectinload(Incident.events), selectinload(Incident.actions)))
    if not inc:
        raise HTTPException(404, "Incident introuvable")
    return inc


@router.patch("/{incident_id}", response_model=IncidentOut)
def update_incident(incident_id: int, data: IncidentUpdate, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)):
    inc = db.get(Incident, incident_id)
    if not inc:
        raise HTTPException(404, "Incident introuvable")

    if data.status and data.status.value != inc.status:
        if data.status not in TRANSITIONS[S(inc.status)]:
            raise HTTPException(409, f"Transition {inc.status} -> {data.status.value} interdite")
        if data.status == S.closed and any(a.status != ActionStatus.verified.value
                                           and a.status != ActionStatus.rejected.value for a in inc.actions):
            raise HTTPException(409, "Clôture impossible : l'effet des actions n'est pas vérifié")
        db.add(IncidentEvent(incident_id=inc.id, actor_id=user.id, kind="status_changed",
                             details={"from": inc.status, "to": data.status.value}))
        inc.status = data.status.value
    if data.assignee_id is not None:
        if not db.get(User, data.assignee_id):
            raise HTTPException(404, "Utilisateur introuvable")
        db.add(IncidentEvent(incident_id=inc.id, actor_id=user.id, kind="assigned",
                             details={"assignee_id": data.assignee_id}))
        inc.assignee_id = data.assignee_id
    audit.log(db, "incident_updated", "incident", inc.id, user.id, details=data.model_dump(mode="json"))
    db.commit()
    return inc
