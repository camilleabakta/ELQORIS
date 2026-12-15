"""Adaptateur entre le modèle métier ELQORIS (FR, /api/v1) et le contrat de l'interface web (EN, /api/ui).

Principe : aucune règle métier n'est dupliquée ici. Les transitions, l'approbation, Shuffle et l'audit
restent portés par les services existants ; ce module traduit les valeurs, calcule les agrégats du
tableau de bord et construit les vues attendues par le frontend.
"""

from __future__ import annotations

from collections import Counter
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.routes.policies import (
    create_policy as business_create_policy,
    delete_policy as business_delete_policy,
    update_policy as business_update_policy,
)
from app.core.enums import (
    AlertSource,
    ApprovalStatus,
    IncidentStatus,
    RiskLevel,
    Severity,
)
from app.models.alert import Alert
from app.models.approval import ApprovalRequest
from app.models.audit import AuditLog
from app.models.incident import Incident, IncidentHistory
from app.models.policy import ResponsePolicy
from app.models.shuffle import ShuffleExecution
from app.models.user import User
from app.schemas.incident import IncidentUpdate
from app.schemas.policy import PolicyCreate, PolicyRead, PolicyUpdate
from app.schemas.ui import (
    UIAlert,
    UIAllowedAction,
    UIAnomalyFactor,
    UIApprovalDecisionResult,
    UIApprovalRequest,
    UIAuditEntry,
    UIDailyCount,
    UIDashboardStats,
    UIDashboardTotals,
    UIIncident,
    UIIncidentActionRequest,
    UIIncidentDetail,
    UIIncidentPage,
    UIIoc,
    UIPolicy,
    UIPolicyCreate,
    UIPolicyUpdate,
    UIResourceContext,
    UIResourceCount,
    UISeverityCount,
    UIStatusCount,
    UITimelineEvent,
    UIUser,
)
from app.services.approval_service import approve_request, reject_request
from app.services.event_labels import build_incident_title, humanize_event_label, strip_severity_prefix
from app.services.incident_service import update_incident
from app.services.policy_engine import _policy_matches_incident, evaluate_policies_for_incident

# --------------------------------------------------------------------------- correspondances de valeurs

SEVERITY_TO_UI = {"critique": "critical", "haute": "high", "moyenne": "medium", "faible": "low", "info": "info"}
SEVERITY_ORDER_UI = ["critical", "high", "medium", "low", "info"]
SEVERITY_RANK_UI = {"critical": 4, "high": 3, "medium": 2, "low": 1, "info": 0}

STATUS_TO_UI = {
    "nouveau": "new",
    "qualifié": "qualified",
    "en attente d'approbation": "pending_approval",
    "en cours": "in_progress",
    "résolu": "resolved",
    "clos": "closed",
}
STATUS_ORDER_UI = ["new", "qualified", "pending_approval", "in_progress", "resolved", "closed"]
UI_STATUS_TO_BACKEND = {v: k for k, v in STATUS_TO_UI.items()}
UI_SEVERITY_TO_BACKEND = {v: k for k, v in SEVERITY_TO_UI.items()}

ROLE_TO_UI = {"admin": "admin", "analyste": "analyst"}
RISK_TO_UI = {"faible": "low", "moyen": "medium", "eleve": "high", "critique": "high"}
RISK_TO_BACKEND = {"low": RiskLevel.FAIBLE, "medium": RiskLevel.MOYEN, "high": RiskLevel.ELEVE}
APPROVAL_STATUS_TO_UI = {"en_attente": "pending", "approuvee": "approved", "refusee": "refused"}
AUDIT_RESULT_TO_UI = {"succes": "success", "echec": "failure", "refuse": "failure"}

OPEN_STATUSES = {
    IncidentStatus.NOUVEAU.value,
    IncidentStatus.QUALIFIE.value,
    IncidentStatus.EN_ATTENTE_APPROBATION.value,
    IncidentStatus.EN_COURS.value,
}

ACTION_LABELS = {
    "block_source_ip": "Bloquer l'adresse IP source",
    "isolate_host": "Isoler l'hôte du réseau",
}

# --------------------------------------------------------------------------- utilitaires


def aware(dt: datetime) -> datetime:
    """SQLite renvoie des dates naïves : on les considère toujours en UTC."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def score_pct(value: float | None) -> int:
    """Score IA du backend (0-1 ou 0-100) -> entier 0-100. Absence de score = 0."""
    if value is None:
        return 0
    pct = value * 100 if value <= 1.0 else value
    return max(0, min(100, round(pct)))


def band_of(score: int) -> str:
    return "high" if score >= 80 else "moderate" if score >= 50 else "low"


def _dig(data: Any, *path: str) -> Any:
    for key in path:
        if not isinstance(data, dict):
            return None
        data = data.get(key)
    return data


def _first_str(raw: dict, *paths: tuple[str, ...]) -> str | None:
    for path in paths:
        value = _dig(raw, *path)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _mitre_from_raw(raw: Any) -> list[str]:
    if not isinstance(raw, dict):
        return []
    found: list[str] = []
    for candidate in (
        raw.get("mitre_techniques"),
        raw.get("mitre"),
        _dig(raw, "rule", "mitre", "id"),
        _dig(raw, "alert", "metadata", "mitre_technique_id"),
    ):
        if isinstance(candidate, str):
            found.append(candidate)
        elif isinstance(candidate, list):
            found.extend(str(item) for item in candidate if isinstance(item, (str, int)))
    return found


# --------------------------------------------------------------------------- chargement


def load_incident(db: Session, incident_id: str) -> Incident:
    incident = db.scalar(
        select(Incident)
        .options(
            selectinload(Incident.assigned_to),
            selectinload(Incident.alerts),
            selectinload(Incident.history).selectinload(IncidentHistory.actor),
        )
        .where(Incident.id == incident_id)
    )
    if incident is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident introuvable.")
    return incident


def _oldest_alert(incident: Incident) -> Alert | None:
    return min(incident.alerts, key=lambda a: aware(a.horodatage), default=None)


def _latest_alert(incident: Incident) -> Alert | None:
    return max(incident.alerts, key=lambda a: (aware(a.horodatage), aware(a.created_at)), default=None)


def _extract_ui_factors(incident: Incident) -> list[UIAnomalyFactor]:
    ordered = sorted(
        incident.alerts,
        key=lambda a: (aware(a.horodatage), aware(a.created_at)),
        reverse=True,
    )
    for alert in ordered:
        if isinstance(alert.ai_factors, list):
            factors: list[UIAnomalyFactor] = []
            for item in alert.ai_factors:
                if not isinstance(item, dict):
                    continue
                label = item.get("label")
                contribution = item.get("contribution")
                if isinstance(label, str) and label.strip() and isinstance(contribution, (int, float)):
                    factors.append(
                        UIAnomalyFactor(
                            label=label.strip(),
                            contribution=max(0, min(100, round(float(contribution)))),
                        )
                    )
            return factors
    return []


def _extract_ui_explanation(incident: Incident, score_100: int) -> str:
    if not _has_ai_score(incident):
        return "Aucun score IA disponible : le service IA n'est pas configuré ou n'a pas répondu."
    latest = _latest_alert(incident)
    if latest is not None and isinstance(latest.ai_explanation, str) and latest.ai_explanation.strip():
        return latest.ai_explanation.strip()
    ordered = sorted(
        incident.alerts,
        key=lambda a: (aware(a.horodatage), aware(a.created_at)),
        reverse=True,
    )
    for alert in ordered:
        if isinstance(alert.ai_explanation, str) and alert.ai_explanation.strip():
            return alert.ai_explanation.strip()
    explanation = f"Score d'anomalie IA : {score_100}/100."
    if incident.ai_risk_summary:
        explanation += f" {incident.ai_risk_summary}."
    return explanation


def incident_score(incident: Incident) -> int:
    scores = [score_pct(a.ai_anomaly_score) for a in incident.alerts if a.ai_anomaly_score is not None]
    return max(scores, default=0)


def _has_ai_score(incident: Incident) -> bool:
    return any(a.ai_anomaly_score is not None for a in incident.alerts)


# --------------------------------------------------------------------------- vues incident


def _display_incident_title(incident: Incident) -> str:
    cleaned = strip_severity_prefix(incident.title)
    legacy_raw = f"{incident.type_evenement} sur {incident.ressource_concernee}"
    if cleaned.lower() == legacy_raw.lower():
        first = _oldest_alert(incident)
        return build_incident_title(
            incident.type_evenement,
            incident.ressource_concernee,
            first.donnees_brutes if first is not None else None,
        )
    return cleaned


def to_ui_incident(incident: Incident) -> UIIncident:
    first = _oldest_alert(incident)
    score = incident_score(incident)
    techniques: list[str] = []
    for alert in incident.alerts:
        for technique in _mitre_from_raw(alert.donnees_brutes):
            if technique not in techniques:
                techniques.append(technique)
    return UIIncident(
        id=incident.id,
        title=_display_incident_title(incident),
        severity=SEVERITY_TO_UI.get(incident.criticite, "info"),
        status=STATUS_TO_UI.get(incident.status, "new"),
        source=first.source if first is not None else "wazuh",
        resource=incident.ressource_concernee,
        anomaly_score=score,
        alert_count=incident.alert_count,
        assignee=incident.assigned_to.full_name if incident.assigned_to else None,
        mitre_techniques=techniques,
        created_at=aware(incident.created_at),
        anomaly_band=band_of(score),
    )


def _needs_approval(policy: ResponsePolicy) -> bool:
    return policy.requires_approval or policy.risk_level in {RiskLevel.ELEVE.value, RiskLevel.CRITIQUE.value}


def applicable_policies(db: Session, incident: Incident) -> list[ResponsePolicy]:
    """Politiques actives qui s'appliquent à l'incident et n'ont pas déjà été traitées."""
    first = _oldest_alert(incident)
    source = first.source if first is not None else None
    policies = db.scalars(
        select(ResponsePolicy).where(ResponsePolicy.is_active.is_(True)).order_by(ResponsePolicy.priority.asc())
    ).all()
    result: list[ResponsePolicy] = []
    for policy in policies:
        if not _policy_matches_incident(policy, incident, source):
            continue
        pending = db.scalar(
            select(ApprovalRequest.id)
            .where(
                ApprovalRequest.incident_id == incident.id,
                ApprovalRequest.policy_id == policy.id,
                ApprovalRequest.status == ApprovalStatus.EN_ATTENTE.value,
            )
            .limit(1)
        )
        executed = db.scalar(
            select(ShuffleExecution.id)
            .where(ShuffleExecution.incident_id == incident.id, ShuffleExecution.policy_id == policy.id)
            .limit(1)
        )
        if pending or executed:
            continue
        result.append(policy)
    return result


def allowed_actions(db: Session, incident: Incident) -> list[UIAllowedAction]:
    """Actions proposées à l'interface ; le backend reste propriétaire de la machine d'états."""
    state = incident.status
    if state == IncidentStatus.NOUVEAU.value:
        return [UIAllowedAction(action="qualify", requires_approval=False), UIAllowedAction(action="assign", requires_approval=False)]
    if state == IncidentStatus.QUALIFIE.value:
        actions = [UIAllowedAction(action="assign", requires_approval=False)]
        policies = applicable_policies(db, incident)
        if policies:
            actions.append(UIAllowedAction(action="launch_response", requires_approval=any(_needs_approval(p) for p in policies)))
        else:
            # Aucune politique applicable : on évite l'impasse en autorisant la résolution manuelle.
            actions.append(UIAllowedAction(action="resolve", requires_approval=False))
        return actions
    if state == IncidentStatus.EN_COURS.value:
        return [UIAllowedAction(action="assign", requires_approval=False), UIAllowedAction(action="resolve", requires_approval=False)]
    if state == IncidentStatus.RESOLU.value:
        return [UIAllowedAction(action="close", requires_approval=False)]
    return []  # en attente d'approbation ou clos


def _resource_context(incident: Incident) -> UIResourceContext:
    ip = os_name = user = None
    iocs: list[UIIoc] = []
    seen: set[tuple[str, str]] = set()

    def add_ioc(kind: str, value: str | None) -> None:
        if value and (kind, value) not in seen:
            seen.add((kind, value))
            iocs.append(UIIoc(type=kind, value=value))  # type: ignore[arg-type]

    for alert in sorted(incident.alerts, key=lambda a: aware(a.horodatage)):
        raw = alert.donnees_brutes if isinstance(alert.donnees_brutes, dict) else {}
        ip = ip or _first_str(raw, ("ip",), ("agent", "ip"), ("src_ip",))
        os_name = os_name or _first_str(raw, ("os",), ("agent", "os", "name"))
        user = user or _first_str(raw, ("user",), ("username",), ("data", "dstuser"))
        add_ioc("ip", _first_str(raw, ("src_ip",), ("srcip",), ("data", "srcip")))
        add_ioc("ip", _first_str(raw, ("dest_ip",)))
        add_ioc("domain", _first_str(raw, ("domain",), ("dns", "rrname")))
        add_ioc("sha256", _first_str(raw, ("sha256",), ("syscheck", "sha256_after")))
    iocs = [i for i in iocs if i.value != incident.ressource_concernee]
    return UIResourceContext(host=incident.ressource_concernee, ip=ip, os=os_name, user=user, iocs=iocs[:20])


def _timeline(incident: Incident) -> list[UITimelineEvent]:
    events: list[UITimelineEvent] = []
    first = _oldest_alert(incident)
    if first is not None:
        label = "Wazuh" if first.source == "wazuh" else "Suricata"
        event_label = humanize_event_label(first.type_evenement, first.donnees_brutes)
        events.append(
            UITimelineEvent(
                id=f"alert-{first.id}",
                timestamp=aware(first.horodatage),
                kind="alert",
                title=f"Première alerte {label} : {event_label}",
            )
        )
    events.append(
        UITimelineEvent(
            id=f"created-{incident.id}",
            timestamp=aware(incident.created_at),
            kind="system",
            title=f"{incident.alert_count} alerte(s) corrélée(s), incident créé",
            actor="Moteur de corrélation",
        )
    )
    for entry in incident.history:
        actor = entry.actor.full_name if entry.actor else None
        events.append(
            UITimelineEvent(
                id=entry.id,
                timestamp=aware(entry.created_at),
                kind="analyst" if entry.actor_id else "system",
                title=entry.comment or f"Statut : {entry.to_status}",
                actor=actor,
            )
        )
    return sorted(events, key=lambda e: e.timestamp)


def to_ui_incident_detail(db: Session, incident: Incident) -> UIIncidentDetail:
    base = to_ui_incident(incident)
    users = db.scalars(select(User).where(User.is_active.is_(True)).order_by(User.full_name)).all()
    return UIIncidentDetail(
        **base.model_dump(),
        allowed_actions=allowed_actions(db, incident),
        assignable_to=[u.full_name for u in users],
        anomaly_factors=_extract_ui_factors(incident),
        resource_context=_resource_context(incident),
        timeline=_timeline(incident),
        anomaly_explanation=_extract_ui_explanation(incident, base.anomaly_score),
    )


def list_ui_incidents(
    db: Session,
    *,
    severity: str | None,
    status_filter: str | None,
    resource: str | None,
    sort: str,
    order: str,
    page: int,
    page_size: int,
) -> UIIncidentPage:
    stmt = select(Incident).options(selectinload(Incident.assigned_to), selectinload(Incident.alerts))
    if severity:
        stmt = stmt.where(Incident.criticite == UI_SEVERITY_TO_BACKEND[severity])
    if status_filter:
        stmt = stmt.where(Incident.status == UI_STATUS_TO_BACKEND[status_filter])
    if resource:
        stmt = stmt.where(Incident.ressource_concernee == resource)
    rows = [to_ui_incident(i) for i in db.scalars(stmt).all()]

    keys = {
        "severity": lambda i: SEVERITY_RANK_UI[i.severity],
        "anomaly_score": lambda i: i.anomaly_score,
        "created_at": lambda i: i.created_at,
    }
    rows.sort(key=lambda i: (keys[sort](i), i.created_at), reverse=(order == "desc"))
    start = (page - 1) * page_size
    return UIIncidentPage(items=rows[start : start + page_size], total=len(rows), page=page, page_size=page_size)


# --------------------------------------------------------------------------- alertes et audit


def list_ui_alerts(incident: Incident) -> list[UIAlert]:
    alerts = sorted(incident.alerts, key=lambda a: aware(a.horodatage))
    out: list[UIAlert] = []
    for alert in alerts:
        score = score_pct(alert.ai_anomaly_score)
        out.append(
            UIAlert(
                id=alert.id,
                source=alert.source,  # type: ignore[arg-type]
                timestamp=aware(alert.horodatage),
                event_type=humanize_event_label(alert.type_evenement, alert.donnees_brutes),
                severity=SEVERITY_TO_UI.get(alert.criticite, "info"),
                resource=alert.ressource_concernee,
                anomaly_band=band_of(score),
                anomaly_score=score,
            )
        )
    return out


_CLOSE_REASONS = {
    "approbations_en_attente": "une demande d'approbation est encore en attente",
    "effet_shuffle_non_verifie": "l'effet de la remédiation n'est pas encore vérifié",
}


def _audit_label(entry: AuditLog) -> str:
    details = entry.details if isinstance(entry.details, dict) else {}
    comment = details.get("comment")
    suffix = f" Justification : {comment}" if comment else ""
    if entry.action == "incident.updated":
        changes = details.get("changes") or []
        return "Incident mis à jour : " + "; ".join(str(c) for c in changes) if changes else "Incident mis à jour"
    if entry.action == "incident.close_blocked":
        reason = _CLOSE_REASONS.get(str(details.get("reason")), "prérequis non remplis")
        return f"Clôture refusée : {reason}"
    if entry.action == "policy.approval_requested":
        return f"Approbation demandée : {details.get('policy_name', 'action de réponse')}"
    if entry.action == "approval.approve":
        return f"Réponse approuvée.{suffix}"
    if entry.action == "approval.reject":
        return f"Réponse refusée.{suffix}"
    if entry.action == "approval.self_decision_blocked":
        return "Décision bloquée : séparation des tâches"
    if entry.action == "shuffle.trigger":
        return f"Workflow Shuffle déclenché ({details.get('workflow_id', 'workflow')})"
    return entry.action


def list_ui_audit(db: Session, incident: Incident) -> list[UIAuditEntry]:
    approval_ids = list(db.scalars(select(ApprovalRequest.id).where(ApprovalRequest.incident_id == incident.id)))
    execution_ids = list(db.scalars(select(ShuffleExecution.id).where(ShuffleExecution.incident_id == incident.id)))
    entries = db.scalars(
        select(AuditLog)
        .where(AuditLog.resource_id.in_([incident.id, *approval_ids, *execution_ids]))
        .order_by(AuditLog.created_at.desc())
    ).all()
    actor_ids = {e.actor_id for e in entries if e.actor_id}
    names = {u.id: u.full_name for u in db.scalars(select(User).where(User.id.in_(actor_ids)))} if actor_ids else {}
    return [
        UIAuditEntry(
            id=e.id,
            actor=names.get(e.actor_id or "", None) or (e.actor_email if e.actor_id else None) or "Système",
            action=_audit_label(e),
            timestamp=aware(e.created_at),
            result=AUDIT_RESULT_TO_UI.get(e.result, "success"),  # type: ignore[arg-type]
        )
        for e in entries
    ]


# --------------------------------------------------------------------------- actions sur incident


def _validation_error(field: str, message: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail=[{"loc": ["body", field], "msg": message, "type": "value_error"}],
    )


def perform_incident_action(db: Session, incident_id: str, request: UIIncidentActionRequest, actor: User) -> Incident:
    incident = load_incident(db, incident_id)
    allowed = {a.action: a for a in allowed_actions(db, incident)}
    if request.action not in allowed:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Action non autorisée dans l'état actuel.")

    if request.action == "assign":
        if not request.assignee or not request.assignee.strip():
            raise _validation_error("assignee", "Un responsable est requis.")
        wanted = request.assignee.strip().lower()
        candidates = db.scalars(select(User).where(User.is_active.is_(True))).all()
        assignee = next(
            (u for u in candidates if wanted in {u.full_name.lower(), u.username.lower(), u.email.lower()}),
            None,
        )
        if assignee is None:
            raise _validation_error("assignee", "Responsable inconnu.")
        update_incident(
            db,
            incident_id=incident.id,
            payload=IncidentUpdate(assigned_to_id=assignee.id, comment=f"Incident assigné à {assignee.full_name}"),
            actor=actor,
        )
    elif request.action == "qualify":
        update_incident(db, incident_id=incident.id, payload=IncidentUpdate(status=IncidentStatus.QUALIFIE, comment="Incident qualifié"), actor=actor)
    elif request.action == "resolve":
        update_incident(db, incident_id=incident.id, payload=IncidentUpdate(status=IncidentStatus.RESOLU, comment="Incident résolu"), actor=actor)
    elif request.action == "close":
        update_incident(db, incident_id=incident.id, payload=IncidentUpdate(status=IncidentStatus.CLOS, comment="Incident clos"), actor=actor)
    elif request.action == "launch_response":
        first = _oldest_alert(incident)
        result = evaluate_policies_for_incident(db, incident=incident, source=first.source if first else None, actor=actor)
        if not result["approvals_created"] and not result["executions_triggered"]:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Aucune politique de réponse applicable.")
    db.commit()
    return load_incident(db, incident.id)


# --------------------------------------------------------------------------- approbations


def to_ui_approval(approval: ApprovalRequest) -> UIApprovalRequest:
    incident = approval.incident
    score = incident_score(incident)
    target = incident.ressource_concernee
    if approval.action_type == "block_source_ip":
        for alert in incident.alerts:
            ip = _first_str(alert.donnees_brutes if isinstance(alert.donnees_brutes, dict) else {}, ("src_ip",), ("srcip",), ("data", "srcip"))
            if ip:
                target = ip
                break
    return UIApprovalRequest(
        id=approval.id,
        action=ACTION_LABELS.get(approval.action_type, approval.action_type.replace("_", " ").capitalize()),
        target=target,
        incident_id=incident.id,
        incident_title=_display_incident_title(incident),
        severity=SEVERITY_TO_UI.get(incident.criticite, "info"),
        risk_level=RISK_TO_UI.get(approval.risk_level, "medium"),
        requested_by=approval.requested_by.full_name if approval.requested_by else "Moteur de politiques",
        requested_at=aware(approval.created_at),
        anomaly_score=score,
        status=APPROVAL_STATUS_TO_UI.get(approval.status, "pending"),  # type: ignore[arg-type]
        justification=approval.decision_comment,
        anomaly_band=band_of(score),
    )


def list_pending_approvals(db: Session) -> list[UIApprovalRequest]:
    rows = db.scalars(
        select(ApprovalRequest)
        .where(ApprovalRequest.status == ApprovalStatus.EN_ATTENTE.value)
        .options(
            selectinload(ApprovalRequest.incident).selectinload(Incident.alerts),
            selectinload(ApprovalRequest.requested_by),
        )
    ).all()
    items = [to_ui_approval(a) for a in rows]
    items.sort(key=lambda a: (-SEVERITY_RANK_UI[a.severity], a.requested_at))
    return items


def decide_approval(db: Session, approval_id: str, decision: str, justification: str, approver: User) -> UIApprovalDecisionResult:
    text = justification.strip()
    if not text:
        raise _validation_error("justification", "Justification requise.")
    if decision == "approve":
        approval, incident, _execution_id = approve_request(db, approval_id=approval_id, approver=approver, comment=text)
    else:
        approval, incident = reject_request(db, approval_id=approval_id, approver=approver, comment=text)
    db.commit()
    fresh_incident = load_incident(db, incident.id)
    db.refresh(approval)
    return UIApprovalDecisionResult(approval=to_ui_approval(approval), incident=to_ui_incident(fresh_incident))


# --------------------------------------------------------------------------- tableau de bord


def _resolved_at(incident: Incident) -> datetime | None:
    moments = [aware(h.created_at) for h in incident.history if h.to_status in {IncidentStatus.RESOLU.value, IncidentStatus.CLOS.value}]
    if moments:
        return min(moments)
    if incident.closed_at is not None:
        return aware(incident.closed_at)
    return aware(incident.updated_at) if incident.updated_at else None


def _avg(values: list[int]) -> int | None:
    return round(sum(values) / len(values)) if values else None


def build_stats(db: Session, days: int) -> UIDashboardStats:
    today = datetime.now(timezone.utc).date()
    first_day: date = today - timedelta(days=days - 1)
    since = datetime(first_day.year, first_day.month, first_day.day, tzinfo=timezone.utc)

    rows = db.scalars(
        select(Incident)
        .options(selectinload(Incident.assigned_to), selectinload(Incident.alerts), selectinload(Incident.history))
        .where(Incident.created_at >= since)
    ).all()

    open_rows = [i for i in rows if i.status in OPEN_STATUSES]
    done_rows = [i for i in rows if i.status not in OPEN_STATUSES]

    mttr_values: list[int] = []
    for incident in done_rows:
        resolved = _resolved_at(incident)
        if resolved is not None:
            mttr_values.append(max(0, round((resolved - aware(incident.created_at)).total_seconds() / 60)))

    by_day: dict[date, int] = {first_day + timedelta(days=n): 0 for n in range(days)}
    for incident in rows:
        key = aware(incident.created_at).date()
        if key in by_day:
            by_day[key] += 1

    severity_counts = Counter(SEVERITY_TO_UI.get(i.criticite, "info") for i in rows)
    status_counts = Counter(STATUS_TO_UI.get(i.status, "new") for i in rows)
    resource_counts = Counter(i.ressource_concernee for i in rows)
    recent = sorted(rows, key=lambda i: aware(i.created_at), reverse=True)[:5]

    return UIDashboardStats(
        days=days,
        totals=UIDashboardTotals(
            open=len(open_rows),
            critical=sum(1 for i in open_rows if i.criticite == "critique"),
            pending_approval=sum(1 for i in rows if i.status == IncidentStatus.EN_ATTENTE_APPROBATION.value),
            mttr_minutes=_avg(mttr_values),
            avg_anomaly_score=_avg([incident_score(i) for i in open_rows]),
        ),
        by_severity=[UISeverityCount(severity=s, count=severity_counts.get(s, 0)) for s in SEVERITY_ORDER_UI],  # type: ignore[arg-type]
        by_status=[UIStatusCount(status=s, count=status_counts.get(s, 0)) for s in STATUS_ORDER_UI],  # type: ignore[arg-type]
        timeline=[UIDailyCount(date=d, count=c) for d, c in by_day.items()],
        top_resources=[
            UIResourceCount(resource=r, count=c)
            for r, c in sorted(resource_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:6]
        ],
        recent=[to_ui_incident(i) for i in recent],
    )


def to_ui_user(user: User) -> UIUser:
    return UIUser(username=user.username, display_name=user.full_name, role=ROLE_TO_UI.get(user.role, "analyst"))  # type: ignore[arg-type]


# --------------------------------------------------------------------------- politiques de réponse


def to_ui_policy(policy: ResponsePolicy | PolicyRead) -> UIPolicy:
    min_crit = policy.min_criticite.value if hasattr(policy.min_criticite, "value") else policy.min_criticite
    risk_val = policy.risk_level.value if hasattr(policy.risk_level, "value") else policy.risk_level
    return UIPolicy(
        id=policy.id,
        name=policy.name,
        description=policy.description,
        is_active=policy.is_active,
        priority=policy.priority,
        match_source=policy.match_source,  # type: ignore[arg-type]
        match_event_type=policy.match_event_type,
        min_severity=SEVERITY_TO_UI.get(min_crit, "medium"),  # type: ignore[arg-type]
        action_type=policy.action_type,
        shuffle_workflow_id=policy.shuffle_workflow_id,
        risk_level=RISK_TO_UI.get(risk_val, "medium"),  # type: ignore[arg-type]
        requires_approval=policy.requires_approval,
        verification_check=policy.verification_check,
        created_at=aware(policy.created_at),
        updated_at=aware(policy.updated_at),
    )


def list_ui_policies(db: Session) -> list[UIPolicy]:
    rows = db.scalars(select(ResponsePolicy).order_by(ResponsePolicy.priority.asc(), ResponsePolicy.name.asc())).all()
    return [to_ui_policy(p) for p in rows]


def create_ui_policy(db: Session, payload: UIPolicyCreate, admin_user: User) -> UIPolicy:
    business_payload = PolicyCreate(
        name=payload.name.strip(),
        description=payload.description.strip(),
        is_active=payload.is_active,
        priority=payload.priority,
        match_source=AlertSource(payload.match_source) if payload.match_source else None,
        match_event_type=payload.match_event_type.strip() if payload.match_event_type and payload.match_event_type.strip() else None,
        min_criticite=Severity(UI_SEVERITY_TO_BACKEND[payload.min_severity]),
        action_type=payload.action_type.strip(),
        shuffle_workflow_id=payload.shuffle_workflow_id.strip(),
        risk_level=RISK_TO_BACKEND[payload.risk_level],
        requires_approval=payload.requires_approval,
        verification_check=payload.verification_check.strip() or "confirm_remediation_effect",
    )
    created = business_create_policy(business_payload, db=db, admin_user=admin_user)
    return to_ui_policy(created)


def update_ui_policy(db: Session, policy_id: str, payload: UIPolicyUpdate, admin_user: User) -> UIPolicy:
    raw = payload.model_dump(exclude_unset=True)
    translated: dict[str, Any] = {}
    if "name" in raw and raw["name"] is not None:
        cleaned_name = raw["name"].strip()
        dup = db.scalar(
            select(ResponsePolicy).where(ResponsePolicy.name == cleaned_name, ResponsePolicy.id != policy_id)
        )
        if dup is not None:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Une politique porte déjà ce nom.")
        translated["name"] = cleaned_name
    if "description" in raw and raw["description"] is not None:
        translated["description"] = raw["description"].strip()
    if "is_active" in raw:
        translated["is_active"] = raw["is_active"]
    if "priority" in raw:
        translated["priority"] = raw["priority"]
    if "match_source" in raw:
        translated["match_source"] = AlertSource(raw["match_source"]) if raw["match_source"] else None
    if "match_event_type" in raw:
        evt = raw["match_event_type"]
        translated["match_event_type"] = evt.strip() if isinstance(evt, str) and evt.strip() else None
    if "min_severity" in raw and raw["min_severity"] is not None:
        translated["min_criticite"] = Severity(UI_SEVERITY_TO_BACKEND[raw["min_severity"]])
    if "action_type" in raw and raw["action_type"] is not None:
        translated["action_type"] = raw["action_type"].strip()
    if "shuffle_workflow_id" in raw and raw["shuffle_workflow_id"] is not None:
        translated["shuffle_workflow_id"] = raw["shuffle_workflow_id"].strip()
    if "risk_level" in raw and raw["risk_level"] is not None:
        translated["risk_level"] = RISK_TO_BACKEND[raw["risk_level"]]
    if "requires_approval" in raw:
        translated["requires_approval"] = raw["requires_approval"]
    if "verification_check" in raw and raw["verification_check"] is not None:
        translated["verification_check"] = raw["verification_check"].strip()

    updated = business_update_policy(policy_id, PolicyUpdate(**translated), db=db, admin_user=admin_user)
    return to_ui_policy(updated)


def delete_ui_policy(db: Session, policy_id: str, admin_user: User) -> None:
    business_delete_policy(policy_id, db=db, admin_user=admin_user)

