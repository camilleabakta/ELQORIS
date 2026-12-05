from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.incident import Incident
from app.models.shuffle import ShuffleExecution
from app.models.user import User
from app.schemas.shuffle import (
    ShuffleCallbackRequest,
    ShuffleExecutionRead,
    ShuffleTriggerRequest,
    ShuffleVerifyRequest,
)
from app.services.shuffle_service import (
    handle_shuffle_callback,
    trigger_shuffle_workflow,
    verify_shuffle_effect,
)

router = APIRouter(prefix="/shuffle", tags=["Orchestration SOAR Shuffle (B8)"])


@router.get("/executions", response_model=list[ShuffleExecutionRead], summary="Lister les exécutions Shuffle")
def list_executions(
    incident_id: str | None = None,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[ShuffleExecutionRead]:
    stmt = select(ShuffleExecution)
    if incident_id:
        stmt = stmt.where(ShuffleExecution.incident_id == incident_id)
    rows = db.scalars(stmt.order_by(ShuffleExecution.triggered_at.desc())).all()
    return [ShuffleExecutionRead.model_validate(r) for r in rows]


@router.post(
    "/trigger",
    response_model=ShuffleExecutionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Déclencher manuellement un workflow Shuffle sur un incident",
)
def manual_trigger(
    payload: ShuffleTriggerRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ShuffleExecutionRead:
    incident = db.get(Incident, payload.incident_id)
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident introuvable.")

    execution = trigger_shuffle_workflow(
        db,
        incident=incident,
        workflow_id=payload.workflow_id,
        policy_id=payload.policy_id,
        payload=payload.payload,
        actor=current_user,
    )
    db.commit()
    db.refresh(execution)
    return ShuffleExecutionRead.model_validate(execution)


@router.post(
    "/callback",
    response_model=ShuffleExecutionRead,
    summary="Webhook de retour Shuffle (résultat d'exécution)",
)
def shuffle_callback(
    payload: ShuffleCallbackRequest,
    x_shuffle_secret: str | None = Header(default=None, alias="X-Shuffle-Secret"),
    db: Session = Depends(get_db),
) -> ShuffleExecutionRead:
    settings = get_settings()
    if settings.SHUFFLE_WEBHOOK_SECRET and x_shuffle_secret != settings.SHUFFLE_WEBHOOK_SECRET:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Secret webhook Shuffle invalide.")

    execution = handle_shuffle_callback(
        db,
        execution_id=payload.execution_id,
        external_execution_id=payload.external_execution_id,
        callback_status=payload.status,
        result_payload=payload.result_payload,
    )
    db.commit()
    db.refresh(execution)
    return ShuffleExecutionRead.model_validate(execution)


@router.post(
    "/executions/{execution_id}/verify",
    response_model=ShuffleExecutionRead,
    summary="Vérifier l'effet de remédiation avant clôture de l'incident",
)
def verify_execution(
    execution_id: str,
    payload: ShuffleVerifyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ShuffleExecutionRead:
    execution = verify_shuffle_effect(
        db,
        execution_id=execution_id,
        passed=payload.passed,
        details=payload.details,
        actor=current_user,
    )
    db.commit()
    db.refresh(execution)
    return ShuffleExecutionRead.model_validate(execution)
