from datetime import datetime, timezone

import httpx
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.enums import AuditResult, IncidentStatus, Severity, max_severity
from app.models.alert import Alert
from app.models.incident import Incident, IncidentHistory
from app.models.user import User
from app.schemas.alert import AlertIngestResult, AlertRead, NormalizedAlertCreate
from app.services.audit_service import record_audit
from app.services.event_labels import build_incident_title, humanize_event_label
from app.services.policy_engine import evaluate_policies_for_incident


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def build_correlation_key(ressource_concernee: str, type_evenement: str) -> str:
    return f"{ressource_concernee.strip().lower()}::{type_evenement.strip().lower()}"


def _fetch_ai_anomaly_score(payload: NormalizedAlertCreate) -> float | None:
    """Appelle le microservice IA (F7) s'il est configuré ; dégradation gracieuse sinon."""
    settings = get_settings()
    if not settings.AI_SERVICE_URL:
        return None
    try:
        resp = httpx.post(
            f"{settings.AI_SERVICE_URL.rstrip('/')}/score",
            json=payload.model_dump(mode="json"),
            timeout=settings.AI_TIMEOUT_SECONDS,
        )
        resp.raise_for_status()
        data = resp.json()
        score = data.get("anomaly_score")
        return float(score) if score is not None else None
    except Exception:
        return None


def _classify_volume_severity(current_criticite: str, alert_count: int) -> str:
    """Escalade automatique de la criticité selon le volume d'alertes corrélées (B4)."""
    escalated = current_criticite
    if alert_count >= 10:
        escalated = max_severity(escalated, Severity.CRITIQUE.value)
    elif alert_count >= 5:
        escalated = max_severity(escalated, Severity.HAUTE.value)
    elif alert_count >= 3:
        escalated = max_severity(escalated, Severity.MOYENNE.value)
    return escalated


def ingest_and_correlate_alert(
    db: Session,
    *,
    payload: NormalizedAlertCreate,
    actor: User | None = None,
    evaluate_policies: bool = True,
) -> AlertIngestResult:
    """Stocke l'alerte normalisée, la corrèle à un incident actif ou en crée un (B3-B4)."""
    settings = get_settings()
    alert_ts = _ensure_utc(payload.horodatage)
    corr_key = build_correlation_key(payload.ressource_concernee, payload.type_evenement)
    ai_score = _fetch_ai_anomaly_score(payload)

    alert = Alert(
        source=payload.source.value,
        horodatage=alert_ts,
        ressource_concernee=payload.ressource_concernee,
        type_evenement=payload.type_evenement,
        criticite=payload.criticite.value,
        donnees_brutes=payload.donnees_brutes,
        correlation_key=corr_key,
        ai_anomaly_score=ai_score,
    )
    db.add(alert)
    db.flush()

    window_seconds = settings.CORRELATION_WINDOW_MINUTES * 60
    active_statuses = [
        IncidentStatus.NOUVEAU.value,
        IncidentStatus.QUALIFIE.value,
        IncidentStatus.EN_ATTENTE_APPROBATION.value,
        IncidentStatus.EN_COURS.value,
    ]
    candidates = db.scalars(
        select(Incident)
        .where(
            Incident.correlation_key == corr_key,
            Incident.status.in_(active_statuses),
        )
        .order_by(Incident.updated_at.desc())
    ).all()

    matched_incident: Incident | None = None
    for candidate in candidates:
        latest_alert_ts = db.scalar(
            select(func.max(Alert.horodatage)).where(Alert.incident_id == candidate.id)
        )
        reference_ts = _ensure_utc(latest_alert_ts or candidate.updated_at or candidate.created_at)
        if abs((alert_ts - reference_ts).total_seconds()) <= window_seconds:
            matched_incident = candidate
            break

    incident_created = False
    if matched_incident is None:
        incident_created = True
        event_label = humanize_event_label(payload.type_evenement, payload.donnees_brutes)
        matched_incident = Incident(
            title=build_incident_title(
                payload.type_evenement,
                payload.ressource_concernee,
                payload.donnees_brutes,
            ),
            description=(
                f"Incident créé automatiquement par corrélation depuis la sonde {payload.source.value} "
                f"({event_label} sur {payload.ressource_concernee})."
            ),
            status=IncidentStatus.NOUVEAU.value,
            criticite=payload.criticite.value,
            ressource_concernee=payload.ressource_concernee,
            type_evenement=payload.type_evenement,
            correlation_key=corr_key,
            alert_count=1,
            ai_risk_summary=f"Score IA initial : {ai_score:.2f}" if ai_score is not None else None,
        )
        db.add(matched_incident)
        db.flush()

        db.add(
            IncidentHistory(
                incident_id=matched_incident.id,
                actor_id=actor.id if actor else None,
                from_status=None,
                to_status=IncidentStatus.NOUVEAU.value,
                comment=f"Incident ouvert suite à l'alerte {alert.id} ({payload.source.value}).",
            )
        )
        record_audit(
            db,
            action="incident.created_by_correlation",
            resource_type="incident",
            resource_id=matched_incident.id,
            result=AuditResult.SUCCES,
            actor=actor,
            actor_label=None if actor else f"sonde:{payload.source.value}",
            details={
                "alert_id": alert.id,
                "correlation_key": corr_key,
                "criticite": matched_incident.criticite,
            },
        )
    else:
        old_criticite = matched_incident.criticite
        matched_incident.alert_count += 1
        new_criticite = max_severity(old_criticite, payload.criticite.value)
        new_criticite = _classify_volume_severity(new_criticite, matched_incident.alert_count)
        matched_incident.criticite = new_criticite
        matched_incident.updated_at = datetime.now(timezone.utc)
        if ai_score is not None:
            matched_incident.ai_risk_summary = f"Dernier score IA : {ai_score:.2f}"

        if new_criticite != old_criticite:
            db.add(
                IncidentHistory(
                    incident_id=matched_incident.id,
                    actor_id=actor.id if actor else None,
                    from_status=matched_incident.status,
                    to_status=matched_incident.status,
                    comment=(
                        f"Criticité réévaluée de '{old_criticite}' à '{new_criticite}' "
                        f"({matched_incident.alert_count} alertes corrélées)."
                    ),
                )
            )

    alert.incident_id = matched_incident.id

    record_audit(
        db,
        action="alert.ingested",
        resource_type="alert",
        resource_id=alert.id,
        result=AuditResult.SUCCES,
        actor=actor,
        actor_label=None if actor else f"sonde:{payload.source.value}",
        details={
            "source": payload.source.value,
            "incident_id": matched_incident.id,
            "incident_created": incident_created,
            "criticite": payload.criticite.value,
        },
    )

    matched_policies: list[str] = []
    if evaluate_policies:
        eval_res = evaluate_policies_for_incident(
            db,
            incident=matched_incident,
            source=payload.source.value,
            actor=actor,
        )
        matched_policies = eval_res["matched_policies"]

    db.flush()
    db.refresh(alert)
    return AlertIngestResult(
        alert=AlertRead.model_validate(alert),
        incident_id=matched_incident.id,
        incident_created=incident_created,
        incident_status=matched_incident.status,
        matched_policies=matched_policies,
    )
