from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Incident, IncidentEvent, ResponseAction, ResponsePolicy
from app.models.enums import SEVERITY_ORDER, ActionStatus, IncidentStatus
from app.services import audit, shuffle


def _matches(policy: ResponsePolicy, incident: Incident, event_types: set[str], sources: set[str]) -> bool:
    m = policy.match or {}
    if "severity_min" in m and SEVERITY_ORDER[incident.severity] < SEVERITY_ORDER[m["severity_min"]]:
        return False
    if "event_type" in m and m["event_type"] not in event_types:
        return False
    if "source" in m and m["source"] not in sources:
        return False
    return True


def evaluate_policies(db: Session, incident: Incident) -> list[ResponseAction]:
    """B6 - applique les politiques actives ; crée les actions (en attente d'approbation ou lancées)."""
    db.refresh(incident, ["alerts", "actions"])
    event_types = {a.event_type for a in incident.alerts}
    sources = {a.source for a in incident.alerts}
    already = {a.policy_id for a in incident.actions}
    created = []
    for policy in db.scalars(select(ResponsePolicy).where(ResponsePolicy.enabled.is_(True))):
        if policy.id in already or not _matches(policy, incident, event_types, sources):
            continue
        action = ResponseAction(incident_id=incident.id, policy_id=policy.id, action=policy.action)
        db.add(action)
        db.flush()
        created.append(action)
        if policy.requires_approval:
            action.status = ActionStatus.pending_approval.value
            incident.status = IncidentStatus.pending_approval.value
            db.add(IncidentEvent(incident_id=incident.id, kind="action_pending_approval",
                                 details={"action_id": action.id, "action": policy.action}))
        else:
            execute(db, action, policy, actor_id=None)
        audit.log(db, "action_created", "response_action", action.id, details={"policy": policy.name})
    return created


def execute(db: Session, action: ResponseAction, policy: ResponsePolicy, actor_id: int | None) -> None:
    """B8 - lance le workflow Shuffle."""
    incident = action.incident
    try:
        action.shuffle_execution_id = shuffle.trigger_workflow(
            policy.workflow_id, {"incident_id": incident.id, "resource": incident.resource, "action": action.action})
        action.status = ActionStatus.running.value
        incident.status = IncidentStatus.in_progress.value
        result = "success"
    except Exception as exc:  # Shuffle injoignable, etc.
        action.status = ActionStatus.failed.value
        action.result = {"error": str(exc)}
        result = "failure"
    db.add(IncidentEvent(incident_id=incident.id, actor_id=actor_id, kind="action_executed",
                         details={"action_id": action.id, "status": action.status}))
    audit.log(db, "action_executed", "response_action", action.id, actor_id, result)


def sync_and_verify(db: Session, action: ResponseAction, policy: ResponsePolicy | None) -> ResponseAction:
    """B8 - récupère le résultat Shuffle puis vérifie l'effet réel."""
    res = shuffle.get_execution(policy.workflow_id if policy else "", action.shuffle_execution_id or "")
    action.result = res
    if res.get("status") == "FINISHED":
        action.status = ActionStatus.succeeded.value
        if shuffle.verify_effect(action.action, action.incident.resource):
            action.status = ActionStatus.verified.value
    elif res.get("status") in {"ABORTED", "FAILED"}:
        action.status = ActionStatus.failed.value
    audit.log(db, "action_synced", "response_action", action.id, details={"status": action.status})
    return action
