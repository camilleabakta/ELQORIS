import os
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.database import Base, get_db
from app.core.enums import UserRole
from app.core.security import hash_password
from app.main import create_app
from app.models.user import User


@pytest.fixture()
def db_session(tmp_path: Path) -> Generator[Session, None, None]:
    db_file = tmp_path / "test_elqoris.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, class_=Session)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    os.environ["SHUFFLE_MODE"] = "mock"
    get_settings.cache_clear()

    app = create_app()

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db

    # Comptes de test standards
    admin = User(
        email="admin@elqoris.io",
        username="admin",
        full_name="Admin Test",
        hashed_password=hash_password("AdminPass123!"),
        role=UserRole.ADMIN.value,
        is_active=True,
    )
    analyst = User(
        email="analyste@elqoris.io",
        username="analyste",
        full_name="Analyste Test",
        hashed_password=hash_password("AnalystPass123!"),
        role=UserRole.ANALYSTE.value,
        is_active=True,
    )
    db_session.add_all([admin, analyst])
    db_session.commit()

    with TestClient(app) as test_client:
        yield test_client


def get_token(client: TestClient, username: str, password: str) -> str:
    resp = client.post(
        "/api/v1/auth/login",
        json={"username_or_email": username, "password": password},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


@pytest.fixture()
def admin_headers(client: TestClient) -> dict[str, str]:
    token = get_token(client, "admin", "AdminPass123!")
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def analyst_headers(client: TestClient) -> dict[str, str]:
    token = get_token(client, "analyste", "AnalystPass123!")
    return {"Authorization": f"Bearer {token}"}
