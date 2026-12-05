from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import AuditResult, UserRole
from app.core.security import get_current_user, require_roles
from app.models.policy import ResponsePolicy
from app.models.user import User
from app.schemas.policy import PolicyCreate, PolicyRead, PolicyUpdate
from app.services.audit_service import record_audit

router = APIRouter(prefix="/policies", tags=["Politiques de réponse (B6)"])


@router.get("", response_model=list[PolicyRead], summary="Lister les politiques de réponse configurées")
def list_policies(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[PolicyRead]:
    policies = db.scalars(select(ResponsePolicy).order_by(ResponsePolicy.priority.asc())).all()
    return [PolicyRead.model_validate(p) for p in policies]


@router.post(
    "",
    response_model=PolicyRead,
    status_code=status.HTTP_201_CREATED,
    summary="Créer une politique de réponse (admin uniquement)",
)
def create_policy(
    payload: PolicyCreate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> PolicyRead:
    existing = db.scalar(select(ResponsePolicy).where(ResponsePolicy.name == payload.name))
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Une politique porte déjà ce nom.")

    policy = ResponsePolicy(
        name=payload.name,
        description=payload.description,
        is_active=payload.is_active,
        priority=payload.priority,
        match_source=payload.match_source.value if payload.match_source else None,
        match_event_type=payload.match_event_type,
        min_criticite=payload.min_criticite.value,
        action_type=payload.action_type,
        shuffle_workflow_id=payload.shuffle_workflow_id,
        risk_level=payload.risk_level.value,
        requires_approval=payload.requires_approval,
        verification_check=payload.verification_check,
    )
    db.add(policy)
    db.flush()

    record_audit(
        db,
        action="policy.created",
        resource_type="response_policy",
        resource_id=policy.id,
        result=AuditResult.SUCCES,
        actor=admin_user,
        details={"name": policy.name, "action_type": policy.action_type, "requires_approval": policy.requires_approval},
    )
    db.commit()
    db.refresh(policy)
    return PolicyRead.model_validate(policy)


@router.patch("/{policy_id}", response_model=PolicyRead, summary="Modifier une politique (admin uniquement)")
def update_policy(
    policy_id: str,
    payload: PolicyUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> PolicyRead:
    policy = db.get(ResponsePolicy, policy_id)
    if policy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Politique introuvable.")

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if hasattr(value, "value"):
            value = value.value
        setattr(policy, field, value)

    record_audit(
        db,
        action="policy.updated",
        resource_type="response_policy",
        resource_id=policy.id,
        result=AuditResult.SUCCES,
        actor=admin_user,
        details={"updated_fields": list(update_data.keys())},
    )
    db.commit()
    db.refresh(policy)
    return PolicyRead.model_validate(policy)


@router.delete("/{policy_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Supprimer une politique (admin uniquement)")
def delete_policy(
    policy_id: str,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> None:
    policy = db.get(ResponsePolicy, policy_id)
    if policy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Politique introuvable.")

    policy_name = policy.name
    db.delete(policy)
    record_audit(
        db,
        action="policy.deleted",
        resource_type="response_policy",
        resource_id=policy_id,
        result=AuditResult.SUCCES,
        actor=admin_user,
        details={"name": policy_name},
    )
    db.commit()
