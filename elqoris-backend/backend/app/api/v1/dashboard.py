from datetime import datetime, timedelta, timezone

from app.api.ids import operation_id
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import Alert, Incident

router = APIRouter(generate_unique_id_function=operation_id, prefix="/dashboard", tags=["dashboard"], dependencies=[Depends(get_current_user)])


def _per_day(db: Session, col, since: datetime) -> list[dict]:
    day = func.date(col)
    rows = db.execute(select(day, func.count()).where(col >= since).group_by(day).order_by(day)).all()
    return [{"date": str(d), "count": n} for d, n in rows]


@router.get("/summary")
def dashboard_summary(db: Session = Depends(get_db), days: int = Query(30, ge=1, le=365)):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    by = lambda col: dict(db.execute(select(col, func.count()).group_by(col)).all())  # noqa: E731
    return {
        "alerts_total": db.scalar(select(func.count(Alert.id))),
        "incidents_total": db.scalar(select(func.count(Incident.id))),
        "incidents_by_severity": by(Incident.severity),
        "incidents_by_status": by(Incident.status),
        "incidents_per_day": _per_day(db, Incident.created_at, since),
        "alerts_per_day": _per_day(db, Alert.created_at, since),
    }
