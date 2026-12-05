from enum import Enum


class UserRole(str, Enum):
    ADMIN = "admin"
    ANALYSTE = "analyste"


class AlertSource(str, Enum):
    WAZUH = "wazuh"
    SURICATA = "suricata"


class Severity(str, Enum):
    CRITIQUE = "critique"
    HAUTE = "haute"
    MOYENNE = "moyenne"
    FAIBLE = "faible"
    INFO = "info"


SEVERITY_RANK: dict[str, int] = {
    Severity.INFO.value: 1,
    Severity.FAIBLE.value: 2,
    Severity.MOYENNE.value: 3,
    Severity.HAUTE.value: 4,
    Severity.CRITIQUE.value: 5,
}


def max_severity(first: str, second: str) -> str:
    """Retourne la criticité la plus élevée entre deux niveaux."""
    if SEVERITY_RANK.get(second, 0) > SEVERITY_RANK.get(first, 0):
        return second
    return first


class IncidentStatus(str, Enum):
    NOUVEAU = "nouveau"
    QUALIFIE = "qualifié"
    EN_ATTENTE_APPROBATION = "en attente d'approbation"
    EN_COURS = "en cours"
    RESOLU = "résolu"
    CLOS = "clos"


# Transitions autorisées pour les opérations CRUD manuelles / automatiques
ALLOWED_INCIDENT_TRANSITIONS: dict[str, set[str]] = {
    IncidentStatus.NOUVEAU.value: {
        IncidentStatus.QUALIFIE.value,
        IncidentStatus.EN_ATTENTE_APPROBATION.value,
        IncidentStatus.EN_COURS.value,
        IncidentStatus.CLOS.value,
    },
    IncidentStatus.QUALIFIE.value: {
        IncidentStatus.EN_ATTENTE_APPROBATION.value,
        IncidentStatus.EN_COURS.value,
        IncidentStatus.RESOLU.value,
        IncidentStatus.CLOS.value,
    },
    IncidentStatus.EN_ATTENTE_APPROBATION.value: {
        IncidentStatus.QUALIFIE.value,
        IncidentStatus.EN_COURS.value,
        IncidentStatus.CLOS.value,
    },
    IncidentStatus.EN_COURS.value: {
        IncidentStatus.EN_ATTENTE_APPROBATION.value,
        IncidentStatus.RESOLU.value,
        IncidentStatus.CLOS.value,
    },
    IncidentStatus.RESOLU.value: {
        IncidentStatus.EN_COURS.value,
        IncidentStatus.CLOS.value,
    },
    IncidentStatus.CLOS.value: {
        IncidentStatus.EN_COURS.value,  # réouverture exceptionnelle
    },
}


class RiskLevel(str, Enum):
    FAIBLE = "faible"
    MOYEN = "moyen"
    ELEVE = "eleve"
    CRITIQUE = "critique"


class ApprovalStatus(str, Enum):
    EN_ATTENTE = "en_attente"
    APPROUVEE = "approuvee"
    REFUSEE = "refusee"


class ExecutionStatus(str, Enum):
    DECLENCHE = "declenche"
    EN_COURS = "en_cours"
    SUCCES = "succes"
    ECHEC = "echec"
    VERIFIE = "verifie"
    VERIFICATION_ECHOUEE = "verification_echouee"


class AuditResult(str, Enum):
    SUCCES = "succes"
    ECHEC = "echec"
    REFUSE = "refuse"
