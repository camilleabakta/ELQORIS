"""Jeu de données de démonstration : alertes réalistes injectées via le moteur de corrélation.

Les incidents, approbations et exécutions Shuffle sont créés par les vrais services (corrélation,
politiques de réponse), pas insérés à la main. Idempotent : ne fait rien si des incidents existent.
Usage : python -m app.seed_demo   (ou SEED_DEMO_DATA=true au démarrage du conteneur backend)
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.enums import AlertSource, Severity
from app.models.incident import Incident
from app.schemas.alert import NormalizedAlertCreate
from app.services.correlation_service import ingest_and_correlate_alert

# (jours dans le passé, source, ressource, type, criticité, nb d'alertes, données brutes)
SCENARIOS = [
    (0.1, "suricata", "poste-07", "c2_communication", "critique", 4,
     {"src_ip": "10.20.7.17", "dest_ip": "198.51.100.44", "domain": "update-check-44.example.net", "user": "m.leroy", "os": "Windows 11", "mitre_techniques": ["T1071.001", "T1572"]}),
    (0.4, "wazuh", "srv-web-01", "ssh_brute_force", "moyenne", 6,
     {"src_ip": "203.0.113.58", "user": "root", "os": "Debian 12", "mitre_techniques": ["T1110.001"]}),
    (0.9, "wazuh", "dc-01", "privilege_escalation", "critique", 3,
     {"ip": "10.20.1.5", "user": "svc-backup", "os": "Windows Server 2022", "mitre_techniques": ["T1003.001"]}),
    (1.6, "wazuh", "poste-12", "malware_detected", "haute", 2,
     {"ip": "10.20.7.22", "user": "s.petit", "os": "Windows 11", "sha256": "9f2b" + "a" * 60, "mitre_techniques": ["T1059.001", "T1547.001"]}),
    (2.3, "suricata", "srv-db-02", "port_scan", "faible", 3,
     {"src_ip": "10.20.9.31", "dest_ip": "10.20.2.12", "mitre_techniques": ["T1046"]}),
    (3.2, "wazuh", "srv-app-03", "data_exfiltration", "haute", 2,
     {"ip": "10.20.3.8", "user": "admin.sys", "os": "Debian 12", "mitre_techniques": ["T1567.002"]}),
    (4.5, "suricata", "srv-dns-01", "dns_tunneling", "moyenne", 4,
     {"src_ip": "10.20.4.9", "domain": "x7f3.tunnel.example.org", "mitre_techniques": ["T1048.003"]}),
    (6.0, "wazuh", "poste-03", "failed_login", "info", 1,
     {"ip": "10.20.7.3", "user": "m.leroy", "os": "Windows 11"}),
    (8.0, "wazuh", "srv-web-01", "file_integrity_change", "moyenne", 2,
     {"ip": "10.20.5.4", "os": "Debian 12", "mitre_techniques": ["T1053.005"]}),
    (11.0, "suricata", "poste-07", "port_scan", "faible", 2,
     {"src_ip": "10.20.7.17", "mitre_techniques": ["T1046"]}),
]


def seed_demo_data(db: Session) -> int:
    """Injecte les scénarios et retourne le nombre d'incidents créés (0 si déjà peuplé)."""
    if (db.scalar(select(func.count()).select_from(Incident)) or 0) > 0:
        return 0

    now = datetime.now(timezone.utc)
    created = 0
    for days_ago, source, resource, event_type, severity, count, raw in SCENARIOS:
        start = now - timedelta(days=days_ago)
        incident_id: str | None = None
        for k in range(count):
            result = ingest_and_correlate_alert(
                db,
                payload=NormalizedAlertCreate(
                    source=AlertSource(source),
                    horodatage=start + timedelta(minutes=2 * k),
                    ressource_concernee=resource,
                    type_evenement=event_type,
                    criticite=Severity(severity),
                    donnees_brutes=raw,
                ),
                actor=None,
            )
            incident_id = result.incident_id
        # L'incident est daté de sa première alerte pour répartir les données sur la fenêtre du tableau de bord
        incident = db.get(Incident, incident_id)
        if incident is not None:
            incident.created_at = start
        created += 1
    db.commit()
    return created


def main() -> None:
    with SessionLocal() as db:
        count = seed_demo_data(db)
    print(f"Données de démonstration : {count} incident(s) créé(s)." if count else "Données de démonstration : base déjà peuplée, rien à faire.")


if __name__ == "__main__":
    main()
