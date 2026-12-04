from app.api.ids import operation_id
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import User
from app.schemas.schemas import UserOut

router = APIRouter(generate_unique_id_function=operation_id, prefix="/users", tags=["users"], dependencies=[Depends(get_current_user)])


@router.get("", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db)):
    """Utilisateurs actifs (pour l'affectation des incidents)."""
    return db.scalars(select(User).where(User.is_active.is_(True)).order_by(User.full_name, User.email)).all()
