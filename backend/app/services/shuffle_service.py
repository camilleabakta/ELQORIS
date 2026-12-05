import uuid
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.enums import AuditResult, ExecutionStatus, IncidentStatus
from app.models.incident import Incident, IncidentHistory
from app.models.shuffle import ShuffleExecution
from app.models.user import User
from app.services.audit_service import record_audit


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def trigger_shuffle_workflow(
    db: Session,
    *,
    incident: Incident,
    workflow_id: str,
    policy_id: str | None = None,
    approval_request_id: str | None = None,
    payload: dict[str, Any] | None = None,
    actor: User | None = None,
) -> ShuffleExecution:
    """Déclenche un workflow Shuffle (mode mock ou HTTP réel) et trace l'exécution (B8)."""
    settings = get_settings()
    enriched_payload: dict[str, Any] = {
        "incident_id": incident.id,
        "ressource_concernee": incident.ressource_concernee,
        "type_evenement": incident.type_evenement,
        "criticite": incident.criticite,
        **(payload or {}),
    }

    execution = ShuffleExecution(
        incident_id=incident.id,
        policy_id=policy_id,
        approval_request_id=approval_request_id,
        workflow_id=workflow_id,
        payload=enriched_payload,
        status=ExecutionStatus.DECLENCHE.value,
        effect_verified=False,
        triggered_by_id=actor.id if actor else None,
        triggered_at=_utcnow(),
    )
    db.add(execution)
    db.flush()

    if settings.SHUFFLE_MODE.lower() == "http":
        url = f"{settings.SHUFFLE_BASE_URL.rstrip('/')}/api/v1/workflows/{workflow_id}/execute"
        headers = {"Content-Type": "application/json"}
        if settings.SHUFFLE_API_KEY:
            headers["Authorization"] = f"Bearer {settings.SHUFFLE_API_KEY}"
        try:
            response = httpx.post(
                url,
                json={"execution_id": execution.id, **enriched_payload},
                headers=headers,
                timeout=settings.SHUFFLE_TIMEOUT_SECONDS,
            )
            response.raise_for_status()
            data = response.json() if response.content else {}
            execution.external_execution_id = str(data.get("execution_id") or data.get("id") or f"shf-{uuid.uuid4().hex[:10]}")
            execution.status = ExecutionStatus.EN_COURS.value
        except Exception as exc:
            execution.status = ExecutionStatus.ECHEC.value
            execution.completed_at = _utcnow()
            execution.result_payload = {"error": str(exc)}
            record_audit(
                db,
                action="shuffle.trigger",
                resource_type="shuffle_execution",
                resource_id=execution.id,
                result=AuditResult.ECHEC,
                actor=actor,
                details={"workflow_id": workflow_id, "incident_id": incident.id, "error": str(exc)},
            )
            return execution
    else:
        # Mode mock pour développement local et tests sans instance Shuffle externe
        execution.external_execution_id = f"mock-shf-{uuid.uuid4().hex[:10]}"
        execution.status = ExecutionStatus.EN_COURS.value

    incident.verification_status = "en_attente_verification"
    if incident.status in {IncidentStatus.NOUVEAU.value, IncidentStatus.QUALIFIE.value, IncidentStatus.EN_ATTENTE_APPROBATION.value}:
        prev = incident.status
        incident.status = IncidentStatus.EN_COURS.value
        db.add(
            IncidentHistory(
                incident_id=incident.id,
                actor_id=actor.id if actor else None,
                from_status=prev,
                to_status=IncidentStatus.EN_COURS.value,
                comment=f"Workflow Shuffle '{workflow_id}' déclenché (exécution {execution.id}).",
            )
        )

    record_audit(
        db,
        action="shuffle.trigger",
        resource_type="shuffle_execution",
        resource_id=execution.id,
        result=AuditResult.SUCCES,
        actor=actor,
        details={
            "workflow_id": workflow_id,
            "external_execution_id": execution.external_execution_id,
            "incident_id": incident.id,
            "mode": settings.SHUFFLE_MODE,
        },
    )
    return execution


def handle_shuffle_callback(
    db: Session,
    *,
    execution_id: str | None,
    external_execution_id: str | None,
    callback_status: ExecutionStatus,
    result_payload: dict[str, Any],
) -> ShuffleExecution:
    """Reçoit le résultat d'exécution renvoyé par Shuffle (B8)."""
    execution: ShuffleExecution | None = None
    if execution_id:
        execution = db.get(ShuffleExecution, execution_id)
    elif external_execution_id:
        execution = db.scalar(
            select(ShuffleExecution).where(ShuffleExecution.external_execution_id == external_execution_id)
        )

    if execution is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exécution Shuffle introuvable.")

    execution.status = callback_status.value
    execution.result_payload = result_payload
    execution.completed_at = _utcnow()

    record_audit(
        db,
        action="shuffle.callback",
        resource_type="shuffle_execution",
        resource_id=execution.id,
        result=AuditResult.SUCCES if callback_status == ExecutionStatus.SUCCES else AuditResult.ECHEC,
        actor_label="shuffle-webhook",
        details={
            "incident_id": execution.incident_id,
            "status": callback_status.value,
            "result_payload": result_payload,
        },
    )
    return execution


def verify_shuffle_effect(
    db: Session,
    *,
    execution_id: str,
    passed: bool,
    details: str,
    actor: User,
) -> ShuffleExecution:
    """Vérifie l'effet concret de la remédiation Shuffle avant clôture de l'incident (B8)."""
    execution = db.get(ShuffleExecution, execution_id)
    if execution is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exécution Shuffle introuvable.")

    if execution.status in {ExecutionStatus.DECLENCHE.value, ExecutionStatus.ECHEC.value}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Impossible de vérifier une exécution au statut '{execution.status}'.",
        )

    execution.effect_verified = passed
    execution.verification_details = details
    execution.verified_at = _utcnow()
    execution.status = ExecutionStatus.VERIFIE.value if passed else ExecutionStatus.VERIFICATION_ECHOUEE.value

    incident = db.get(Incident, execution.incident_id)
    if incident is not None:
        if passed:
            incident.verification_status = "verifie"
            if incident.status != IncidentStatus.CLOS.value:
                prev = incident.status
                incident.status = IncidentStatus.RESOLU.value
                db.add(
                    IncidentHistory(
                        incident_id=incident.id,
                        actor_id=actor.id,
                        from_status=prev,
                        to_status=IncidentStatus.RESOLU.value,
                        comment=f"Effet Shuffle vérifié ({execution.workflow_id}) : {details}",
                    )
                )
        else:
            incident.verification_status = "echec"
            db.add(
                IncidentHistory(
                    incident_id=incident.id,
                    actor_id=actor.id,
                    from_status=incident.status,
                    to_status=incident.status,
                    comment=f"Échec de vérification de l'effet Shuffle ({execution.workflow_id}) : {details}",
                )
            )

    record_audit(
        db,
        action="shuffle.verify_effect",
        resource_type="shuffle_execution",
        resource_id=execution.id,
        result=AuditResult.SUCCES if passed else AuditResult.ECHEC,
        actor=actor,
        details={
            "incident_id": execution.incident_id,
            "effect_verified": passed,
            "verification_details": details,
        },
    )
    return execution
