from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Alert, Incident, IncidentEvent
from app.models.enums import SEVERITY_ORDER, IncidentStatus


def correlate(db: Session, alert: Alert) -> Incident:
    """B4 - règle de départ : même ressource + incident encore ouvert dans la fenêtre => même incident.
    TODO: enrichir (même IP source, même type d'attaque, seuils de volume...)."""
    window_start = alert.timestamp - timedelta(minutes=settings.CORRELATION_WINDOW_MINUTES)
    incident = db.scalars(
        select(Incident)
        .where(Incident.resource == alert.resource,
               Incident.status != IncidentStatus.closed.value,
               Incident.updated_at >= window_start)
        .order_by(Incident.updated_at.desc())
    ).first()

    if incident is None:
        incident = Incident(title=f"{alert.event_type} sur {alert.resource}",
                            resource=alert.resource, severity=alert.severity)
        db.add(incident)
        db.flush()
        db.add(IncidentEvent(incident_id=incident.id, kind="incident_created",
                             details={"first_alert_id": alert.id}))
    else:
        db.add(IncidentEvent(incident_id=incident.id, kind="alert_added", details={"alert_id": alert.id}))
        if SEVERITY_ORDER[alert.severity] > SEVERITY_ORDER[incident.severity]:  # criticité = max des alertes
            incident.severity = alert.severity

    alert.incident_id = incident.id
    return incident
