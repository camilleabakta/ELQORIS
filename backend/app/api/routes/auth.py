from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.enums import AuditResult, UserRole
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    require_roles,
    verify_password,
)
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse, UserCreate, UserRead
from app.services.audit_service import record_audit

router = APIRouter(prefix="/auth", tags=["Authentification & Rôles (B2)"])


@router.post("/login", response_model=TokenResponse, summary="Connexion et obtention d'un jeton JWT")
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    settings = get_settings()
    user = db.scalar(
        select(User).where(
            or_(
                User.email == payload.username_or_email,
                User.username == payload.username_or_email,
            )
        )
    )
    client_ip = request.client.host if request.client else None

    if user is None or not user.is_active or not verify_password(payload.password, user.hashed_password):
        record_audit(
            db,
            action="auth.login",
            resource_type="user",
            resource_id=user.id if user else None,
            result=AuditResult.ECHEC,
            actor_label=payload.username_or_email,
            details={"reason": "identifiants_invalides_ou_compte_inactif"},
            ip_address=client_ip,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Identifiants incorrects ou compte inactif.",
        )

    token = create_access_token(user)
    record_audit(
        db,
        action="auth.login",
        resource_type="user",
        resource_id=user.id,
        result=AuditResult.SUCCES,
        actor=user,
        ip_address=client_ip,
    )
    db.commit()

    return TokenResponse(
        access_token=token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserRead.model_validate(user),
    )


@router.get("/me", response_model=UserRead, summary="Profil de l'utilisateur connecté")
def get_me(current_user: User = Depends(get_current_user)) -> UserRead:
    return UserRead.model_validate(current_user)


@router.get("/users", response_model=list[UserRead], summary="Lister les utilisateurs actifs")
def list_users(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> list[UserRead]:
    users = db.scalars(select(User).order_by(User.created_at.asc())).all()
    return [UserRead.model_validate(u) for u in users]


@router.post(
    "/users",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
    summary="Créer un compte utilisateur (admin uniquement)",
)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
) -> UserRead:
    existing = db.scalar(
        select(User).where(or_(User.email == payload.email, User.username == payload.username))
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un utilisateur avec cet email ou ce nom d'utilisateur existe déjà.",
        )

    user = User(
        email=payload.email,
        username=payload.username,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=payload.role.value,
        is_active=True,
    )
    db.add(user)
    db.flush()

    record_audit(
        db,
        action="user.created",
        resource_type="user",
        resource_id=user.id,
        result=AuditResult.SUCCES,
        actor=admin_user,
        details={"email": user.email, "username": user.username, "role": user.role},
    )
    db.commit()
    db.refresh(user)
    return UserRead.model_validate(user)
