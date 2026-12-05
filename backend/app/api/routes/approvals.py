from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.enums import ApprovalStatus, UserRole
from app.core.security import get_current_user, require_roles
from app.models.approval import ApprovalRequest
from app.models.user import User
from app.schemas.approval import (
    ApprovalActionResponse,
    ApprovalDecisionRequest,
    ApprovalRead,
)
from app.services.approval_service import approve_request, reject_request

router = APIRouter(prefix="/approvals", tags=["Circuit d'approbation (B7)"])


@router.get("", response_model=list[ApprovalRead], summary="Lister les demandes d'approbation")
def list_approvals(
    status_filter: ApprovalStatus | None = None,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[ApprovalRead]:
    stmt = select(ApprovalRequest)
    if status_filter:
        stmt = stmt.where(ApprovalRequest.status == status_filter.value)
    items = db.scalars(stmt.order_by(ApprovalRequest.created_at.desc())).all()
    return [ApprovalRead.model_validate(item) for item in items]


@router.get("/{approval_id}", response_model=ApprovalRead, summary="Détail d'une demande d'approbation")
def get_approval(
    approval_id: str,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> ApprovalRead:
    approval = db.get(ApprovalRequest, approval_id)
    if approval is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Demande d'approbation introuvable.")
    return ApprovalRead.model_validate(approval)


@router.post(
    "/{approval_id}/approve",
    response_model=ApprovalActionResponse,
    summary="Approuver une action sensible et lancer Shuffle (admin uniquement)",
)
def approve_action(
    approval_id: str,
    payload: ApprovalDecisionRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> ApprovalActionResponse:
    approval, incident, execution_id = approve_request(
        db,
        approval_id=approval_id,
        approver=admin_user,
        comment=payload.comment,
    )
    db.commit()
    db.refresh(approval)
    return ApprovalActionResponse(
        approval=ApprovalRead.model_validate(approval),
        incident_status=incident.status,
        shuffle_execution_id=execution_id,
    )


@router.post(
    "/{approval_id}/reject",
    response_model=ApprovalActionResponse,
    summary="Refuser une action sensible avec justification (admin uniquement)",
)
def reject_action(
    approval_id: str,
    payload: ApprovalDecisionRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> ApprovalActionResponse:
    approval, incident = reject_request(
        db,
        approval_id=approval_id,
        approver=admin_user,
        comment=payload.comment,
    )
    db.commit()
    db.refresh(approval)
    return ApprovalActionResponse(
        approval=ApprovalRead.model_validate(approval),
        incident_status=incident.status,
        shuffle_execution_id=None,
    )
