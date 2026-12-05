from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.enums import ApprovalStatus, AuditResult, IncidentStatus
from app.models.approval import ApprovalRequest
from app.models.incident import Incident, IncidentHistory
from app.models.policy import ResponsePolicy
from app.models.user import User
from app.services.audit_service import record_audit
from app.services.shuffle_service import trigger_shuffle_workflow


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _get_pending_approval(db: Session, approval_id: str, actor: User) -> ApprovalRequest:
    settings = get_settings()
    approval = db.get(ApprovalRequest, approval_id)
    if approval is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Demande d'approbation introuvable.")

    if approval.status != ApprovalStatus.EN_ATTENTE.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cette demande a déjà été traitée (statut : {approval.status}).",
        )

    if not settings.ALLOW_SELF_APPROVAL and approval.requested_by_id and approval.requested_by_id == actor.id:
        record_audit(
            db,
            action="approval.self_decision_blocked",
            resource_type="approval_request",
            resource_id=approval.id,
            result=AuditResult.REFUSE,
            actor=actor,
            details={"reason": "auto-approbation interdite"},
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Séparation des tâches : vous ne pouvez pas approuver ou refuser votre propre demande.",
        )
    return approval


def approve_request(
    db: Session,
    *,
    approval_id: str,
    approver: User,
    comment: str,
) -> tuple[ApprovalRequest, Incident, str | None]:
    """Approuve une action sensible et déclenche automatiquement le workflow Shuffle associé (B7 -> B8)."""
    approval = _get_pending_approval(db, approval_id, approver)
    incident = db.get(Incident, approval.incident_id)
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident lié introuvable.")

    approval.status = ApprovalStatus.APPROUVEE.value
    approval.decided_by_id = approver.id
    approval.decision_comment = comment
    approval.decided_at = _utcnow()

    prev_status = incident.status
    incident.status = IncidentStatus.EN_COURS.value
    db.add(
        IncidentHistory(
            incident_id=incident.id,
            actor_id=approver.id,
            from_status=prev_status,
            to_status=IncidentStatus.EN_COURS.value,
            comment=f"Action '{approval.action_type}' approuvée : {comment}",
        )
    )

    record_audit(
        db,
        action="approval.approve",
        resource_type="approval_request",
        resource_id=approval.id,
        result=AuditResult.SUCCES,
        actor=approver,
        details={"incident_id": incident.id, "action_type": approval.action_type, "comment": comment},
    )

    workflow_id = "default-remediation-workflow"
    if approval.policy_id:
        policy = db.get(ResponsePolicy, approval.policy_id)
        if policy:
            workflow_id = policy.shuffle_workflow_id

    execution = trigger_shuffle_workflow(
        db,
        incident=incident,
        workflow_id=workflow_id,
        policy_id=approval.policy_id,
        approval_request_id=approval.id,
        payload={"action_type": approval.action_type, "approved_by": approver.email},
        actor=approver,
    )
    return approval, incident, execution.id


def reject_request(
    db: Session,
    *,
    approval_id: str,
    approver: User,
    comment: str,
) -> tuple[ApprovalRequest, Incident]:
    """Refuse une action sensible avec justification obligatoire (B7)."""
    approval = _get_pending_approval(db, approval_id, approver)
    incident = db.get(Incident, approval.incident_id)
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident lié introuvable.")

    approval.status = ApprovalStatus.REFUSEE.value
    approval.decided_by_id = approver.id
    approval.decision_comment = comment
    approval.decided_at = _utcnow()

    prev_status = incident.status
    incident.status = IncidentStatus.QUALIFIE.value
    db.add(
        IncidentHistory(
            incident_id=incident.id,
            actor_id=approver.id,
            from_status=prev_status,
            to_status=IncidentStatus.QUALIFIE.value,
            comment=f"Action '{approval.action_type}' refusée : {comment}",
        )
    )

    record_audit(
        db,
        action="approval.reject",
        resource_type="approval_request",
        resource_id=approval.id,
        result=AuditResult.REFUSE,
        actor=approver,
        details={"incident_id": incident.id, "action_type": approval.action_type, "comment": comment},
    )
    return approval, incident
