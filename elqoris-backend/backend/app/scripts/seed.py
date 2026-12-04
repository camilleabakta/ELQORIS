"""Crée l'admin initial : python -m app.scripts.seed admin@elqoris.local MotDePasse123"""
import sys

from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import User
from app.models.enums import Role

email, password = sys.argv[1], sys.argv[2]
with SessionLocal() as db:
    if not db.scalar(select(User).where(User.email == email)):
        db.add(User(email=email, full_name="Admin", role=Role.admin.value, hashed_password=hash_password(password)))
        db.commit()
        print("Admin créé")
    else:
        print("Existe déjà")
