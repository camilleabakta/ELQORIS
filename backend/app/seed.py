"""Script d'initialisation idempotent (comptes admin/analyste et politiques de réponse de base)."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.enums import AlertSource, RiskLevel, Severity, UserRole
from app.core.security import hash_password
from app.models.policy import ResponsePolicy
from app.models.user import User


def seed_database(db: Session) -> None:
    default_users = [
        {
            "email": "admin@elqoris.io",
            "username": "admin",
            "full_name": "Administrateur ELQORIS",
            "password": "AdminPassword123!",
            "role": UserRole.ADMIN.value,
        },
        {
            "email": "analyste@elqoris.io",
            "username": "analyste",
            "full_name": "Analyste SOC",
            "password": "AnalystPassword123!",
            "role": UserRole.ANALYSTE.value,
        },
    ]

    for spec in default_users:
        exists = db.scalar(select(User).where(User.email == spec["email"]))
        if not exists:
            db.add(
                User(
                    email=spec["email"],
                    username=spec["username"],
                    full_name=spec["full_name"],
                    hashed_password=hash_password(spec["password"]),
                    role=spec["role"],
                    is_active=True,
                )
            )

    default_policies = [
        {
            "name": "Blocage IP automatique sur brute-force SSH",
            "description": "Bloque l'IP source via Shuffle sur alerte Wazuh ssh_brute_force de criticité moyenne ou plus.",
            "is_active": True,
            "priority": 10,
            "match_source": AlertSource.WAZUH.value,
            "match_event_type": "ssh_brute_force",
            "min_criticite": Severity.MOYENNE.value,
            "action_type": "block_source_ip",
            "shuffle_workflow_id": "wf-block-ip-firewall",
            "risk_level": RiskLevel.FAIBLE.value,
            "requires_approval": False,
            "verification_check": "Vérifier que l'IP source est présente dans la liste de blocage pare-feu",
        },
        {
            "name": "Isolation hôte sur activité C2 / Ransomware",
            "description": "Isole la machine compromise via EDR/Shuffle ; approbation administrateur obligatoire.",
            "is_active": True,
            "priority": 5,
            "match_source": None,
            "match_event_type": "c2_communication",
            "min_criticite": Severity.HAUTE.value,
            "action_type": "isolate_host",
            "shuffle_workflow_id": "wf-isolate-endpoint",
            "risk_level": RiskLevel.CRITIQUE.value,
            "requires_approval": True,
            "verification_check": "Vérifier l'isolation réseau effective de l'hôte concerné",
        },
    ]

    for spec in default_policies:
        exists = db.scalar(select(ResponsePolicy).where(ResponsePolicy.name == spec["name"]))
        if not exists:
            db.add(ResponsePolicy(**spec))

    db.commit()


if __name__ == "__main__":
    with SessionLocal() as session:
        seed_database(session)
        print("Données initiales ELQORIS injectées avec succès.")
