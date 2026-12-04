from app.api.ids import operation_id
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.db.session import get_db
from app.models import ResponsePolicy, User
from app.models.enums import Role
from app.schemas.schemas import PolicyIn, PolicyOut
from app.services import audit

router = APIRouter(generate_unique_id_function=operation_id, prefix="/policies", tags=["policies"])
admin_only = require_roles(Role.admin.value)


@router.get("", response_model=list[PolicyOut], dependencies=[Depends(get_current_user)])
def list_policies(db: Session = Depends(get_db)):
    return db.scalars(select(ResponsePolicy)).all()


@router.post("", response_model=PolicyOut, status_code=201)
def create_policy(data: PolicyIn, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    p = ResponsePolicy(**data.model_dump())
    db.add(p)
    db.flush()
    audit.log(db, "policy_created", "policy", p.id, admin.id)
    db.commit()
    return p


@router.put("/{policy_id}", response_model=PolicyOut)
def update_policy(policy_id: int, data: PolicyIn, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    p = db.get(ResponsePolicy, policy_id)
    if not p:
        raise HTTPException(404, "Politique introuvable")
    for k, v in data.model_dump().items():
        setattr(p, k, v)
    audit.log(db, "policy_updated", "policy", p.id, admin.id)
    db.commit()
    return p


@router.delete("/{policy_id}", status_code=204)
def delete_policy(policy_id: int, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    p = db.get(ResponsePolicy, policy_id)
    if not p:
        raise HTTPException(404, "Politique introuvable")
    db.delete(p)
    audit.log(db, "policy_deleted", "policy", policy_id, admin.id)
    db.commit()
