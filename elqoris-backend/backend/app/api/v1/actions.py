from app.api.ids import operation_id
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.db.session import get_db
from app.models import IncidentEvent, ResponseAction, ResponsePolicy, User
from app.models.enums import ActionStatus, Role
from app.schemas.schemas import ActionDetail, ActionOut, Decision
from app.services import audit, response

router = APIRouter(generate_unique_id_function=operation_id, prefix="/actions", tags=["actions"])


def to_detail(db: Session, a: ResponseAction) -> ActionDetail:
    policy = db.get(ResponsePolicy, a.policy_id) if a.policy_id else None
    return ActionDetail(
        **ActionOut.model_validate(a).model_dump(),
        incident_title=a.incident.title, incident_severity=a.incident.severity,
        incident_resource=a.incident.resource,
        policy_name=policy.name if policy else None, risk_level=policy.risk_level if policy else None)


def _get(db: Session, action_id: int) -> ResponseAction:
    a = db.get(ResponseAction, action_id)
    if not a:
        raise HTTPException(404, "Action introuvable")
    return a


@router.get("", response_model=list[ActionDetail], dependencies=[Depends(get_current_user)])
def list_actions(db: Session = Depends(get_db), status: ActionStatus | None = None,
                 incident_id: int | None = None):
    q = select(ResponseAction).order_by(ResponseAction.created_at.desc())
    if status:
        q = q.where(ResponseAction.status == status.value)
    if incident_id:
        q = q.where(ResponseAction.incident_id == incident_id)
    return [to_detail(db, a) for a in db.scalars(q)]


@router.get("/{action_id}", response_model=ActionDetail, dependencies=[Depends(get_current_user)])
def get_action(action_id: int, db: Session = Depends(get_db)):
    return to_detail(db, _get(db, action_id))


def _decide(db: Session, action: ResponseAction, user: User, data: Decision, approve: bool) -> ResponseAction:
    if action.status != ActionStatus.pending_approval.value:
        raise HTTPException(409, "Action déjà traitée")
    action.decided_by, action.justification = user.id, data.justification
    action.status = (ActionStatus.approved if approve else ActionStatus.rejected).value
    db.add(IncidentEvent(incident_id=action.incident_id, actor_id=user.id,
                         kind="action_approved" if approve else "action_rejected",
                         details={"action_id": action.id, "justification": data.justification}))
    audit.log(db, "action_approved" if approve else "action_rejected", "response_action", action.id, user.id,
              details={"justification": data.justification})
    if approve:  # B7 -> B8
        policy = db.get(ResponsePolicy, action.policy_id) if action.policy_id else None
        response.execute(db, action, policy, user.id)
    db.commit()
    return action


@router.post("/{action_id}/approve", response_model=ActionDetail)
def approve_action(action_id: int, data: Decision, db: Session = Depends(get_db),
            user: User = Depends(require_roles(Role.admin.value))):
    return to_detail(db, _decide(db, _get(db, action_id), user, data, True))


@router.post("/{action_id}/reject", response_model=ActionDetail)
def reject_action(action_id: int, data: Decision, db: Session = Depends(get_db),
           user: User = Depends(require_roles(Role.admin.value))):
    return to_detail(db, _decide(db, _get(db, action_id), user, data, False))


@router.post("/{action_id}/sync", response_model=ActionDetail)
def sync_action(action_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    """Récupère le résultat Shuffle et vérifie l'effet (appelable par le front ou un job périodique)."""
    a = _get(db, action_id)
    policy = db.get(ResponsePolicy, a.policy_id) if a.policy_id else None
    response.sync_and_verify(db, a, policy)
    db.commit()
    return to_detail(db, a)
