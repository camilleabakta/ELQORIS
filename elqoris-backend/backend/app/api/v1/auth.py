from app.api.ids import operation_id
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.security import create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.models import User
from app.models.enums import Role
from app.schemas.schemas import Token, UserCreate, UserOut
from app.services import audit

router = APIRouter(generate_unique_id_function=operation_id, prefix="/auth", tags=["auth"])


@router.post("/login", response_model=Token)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == form.username))
    if not user or not user.is_active or not verify_password(form.password, user.hashed_password):
        audit.log(db, "login", "user", None, result="failure", details={"email": form.username})
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Identifiants incorrects")
    audit.log(db, "login", "user", user.id, user.id)
    db.commit()
    return Token(access_token=create_access_token(str(user.id), user.role))


@router.get("/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user)):
    return user


@router.post("/users", response_model=UserOut, status_code=201)
def create_user(data: UserCreate, db: Session = Depends(get_db),
                admin: User = Depends(require_roles(Role.admin.value))):
    if db.scalar(select(User).where(User.email == data.email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email déjà utilisé")
    user = User(email=data.email, full_name=data.full_name, role=data.role.value,
                hashed_password=hash_password(data.password))
    db.add(user)
    db.flush()
    audit.log(db, "user_created", "user", user.id, admin.id)
    db.commit()
    return user
