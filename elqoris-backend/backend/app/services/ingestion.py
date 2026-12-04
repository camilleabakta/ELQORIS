from sqlalchemy.orm import Session

from app.models import Alert
from app.schemas.schemas import AlertIn
from app.services import ai_client, audit, correlation, response


def ingest_alert(db: Session, data: AlertIn) -> Alert:
    """B3 -> B4 -> B6 : stocke l'alerte, la score (IA), corrèle, applique les politiques."""
    alert = Alert(**data.model_dump(mode="json") | {"timestamp": data.timestamp})
    alert.ai_score = ai_client.score_alert(data.model_dump(mode="json"))
    db.add(alert)
    db.flush()
    incident = correlation.correlate(db, alert)
    audit.log(db, "alert_ingested", "alert", alert.id, details={"incident_id": incident.id})
    response.evaluate_policies(db, incident)
    db.commit()
    return alert
