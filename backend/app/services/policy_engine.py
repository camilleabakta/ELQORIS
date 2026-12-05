from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.enums import (
    ApprovalStatus,
    AuditResult,
    IncidentStatus,
    RiskLevel,
    SEVERITY_RANK,
)
from app.models.approval import ApprovalRequest
from app.models.incident import Incident, IncidentHistory
from app.models.policy import ResponsePolicy
from app.models.shuffle import ShuffleExecution
from app.models.user import User
from app.services.audit_service import record_audit
from app.services.shuffle_service import trigger_shuffle_workflow


def _policy_matches_incident(policy: ResponsePolicy, incident: Incident, source: str | None) -> bool:
    if policy.match_source and source and policy.match_source.lower() != source.lower():
        return False
    if policy.match_event_type and policy.match_event_type.lower() != incident.type_evenement.lower():
        return False
    incident_rank = SEVERITY_RANK.get(incident.criticite, 0)
    required_rank = SEVERITY_RANK.get(policy.min_criticite, 0)
    return incident_rank >= required_rank


def evaluate_policies_for_incident(
    db: Session,
    *,
    incident: Incident,
    source: str | None = None,
    actor: User | None = None,
) -> dict[str, list[str]]:
    """Évalue les politiques de réponse actives sur un incident (B6)."""
    policies = db.scalars(
        select(ResponsePolicy)
        .where(ResponsePolicy.is_active.is_(True))
        .order_by(ResponsePolicy.priority.asc())
    ).all()

    matched_names: list[str] = []
    approvals_created: list[str] = []
    executions_triggered: list[str] = []

    for policy in policies:
        if not _policy_matches_incident(policy, incident, source):
            continue

        matched_names.append(policy.name)

        # Éviter les doublons si la politique a déjà une demande en attente ou une exécution sur cet incident
        existing_approval = db.scalar(
            select(ApprovalRequest).where(
                ApprovalRequest.incident_id == incident.id,
                ApprovalRequest.policy_id == policy.id,
                ApprovalRequest.status == ApprovalStatus.EN_ATTENTE.value,
            )
        )
        existing_exec = db.scalar(
            select(ShuffleExecution).where(
                ShuffleExecution.incident_id == incident.id,
                ShuffleExecution.policy_id == policy.id,
            )
        )
        if existing_approval or existing_exec:
            continue

        needs_approval = policy.requires_approval or policy.risk_level in {
            RiskLevel.ELEVE.value,
            RiskLevel.CRITIQUE.value,
        }

        if needs_approval:
            approval = ApprovalRequest(
                incident_id=incident.id,
                policy_id=policy.id,
                requested_by_id=actor.id if actor else None,
                action_type=policy.action_type,
                risk_level=policy.risk_level,
                justification_demande=(
                    f"Politique '{policy.name}' déclenchée pour {incident.type_evenement} "
                    f"sur {incident.ressource_concernee} (criticité : {incident.criticite})."
                ),
                status=ApprovalStatus.EN_ATTENTE.value,
            )
            db.add(approval)
            db.flush()
            approvals_created.append(approval.id)

            if incident.status != IncidentStatus.EN_ATTENTE_APPROBATION.value:
                prev_status = incident.status
                incident.status = IncidentStatus.EN_ATTENTE_APPROBATION.value
                db.add(
                    IncidentHistory(
                        incident_id=incident.id,
                        actor_id=actor.id if actor else None,
                        from_status=prev_status,
                        to_status=IncidentStatus.EN_ATTENTE_APPROBATION.value,
                        comment=f"Action sensible '{policy.action_type}' en attente d'approbation (politique '{policy.name}').",
                    )
                )

            record_audit(
                db,
                action="policy.approval_requested",
                resource_type="approval_request",
                resource_id=approval.id,
                result=AuditResult.SUCCES,
                actor=actor,
                details={
                    "policy_id": policy.id,
                    "policy_name": policy.name,
                    "incident_id": incident.id,
                    "risk_level": policy.risk_level,
                },
            )
        else:
            execution = trigger_shuffle_workflow(
                db,
                incident=incident,
                workflow_id=policy.shuffle_workflow_id,
                policy_id=policy.id,
                payload={"action_type": policy.action_type, "policy_name": policy.name},
                actor=actor,
            )
            executions_triggered.append(execution.id)

    return {
        "matched_policies": matched_names,
        "approvals_created": approvals_created,
        "executions_triggered": executions_triggered,
    }
