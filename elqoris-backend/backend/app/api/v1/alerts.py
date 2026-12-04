from app.api.ids import operation_id
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, verify_ingest_key
from app.db.session import get_db
from app.models import Alert
from app.schemas.schemas import AlertIn, AlertOut
from app.services.ingestion import ingest_alert

router = APIRouter(generate_unique_id_function=operation_id, prefix="/alerts", tags=["alerts"])


@router.post("", response_model=AlertOut, status_code=201, dependencies=[Depends(verify_ingest_key)])
def receive_alert(data: AlertIn, db: Session = Depends(get_db)):
    """Point d'entrée des sondes (header X-API-Key)."""
    return ingest_alert(db, data)


@router.get("", response_model=list[AlertOut], dependencies=[Depends(get_current_user)])
def list_alerts(db: Session = Depends(get_db), source: str | None = None,
                incident_id: int | None = None, limit: int = Query(50, le=500), offset: int = 0):
    q = select(Alert).order_by(Alert.timestamp.desc()).limit(limit).offset(offset)
    if source:
        q = q.where(Alert.source == source)
    if incident_id:
        q = q.where(Alert.incident_id == incident_id)
    return db.scalars(q).all()
