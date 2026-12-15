"""Libellés lisibles pour les alertes et incidents issus de Wazuh et Suricata."""

from __future__ import annotations

import re
from typing import Any

SEVERITY_TITLE_PREFIX_RE = re.compile(r"^\[(INFO|FAIBLE|MOYENNE|HAUTE|CRITIQUE)\]\s*", re.IGNORECASE)
WAZUH_SLUG_RE = re.compile(r"^wazuh_(\d+)_(.+)$", re.IGNORECASE)

KNOWN_EVENT_LABELS: dict[str, str] = {
    "ssh_brute_force": "Force brute SSH",
    "brute_force": "Tentative de force brute",
    "c2_communication": "Communication C2 suspectée",
    "port_scan": "Scan de ports",
    "file_integrity_change": "Modification de fichier (intégrité)",
    "privilege_escalation": "Élévation de privilèges",
    "malware_detected": "Malware détecté",
    "data_exfiltration": "Exfiltration de données",
    "dns_tunneling": "Tunnel DNS suspect",
    "failed_login": "Échec de connexion",
    "sql_injection_attempt": "Tentative d'injection SQL",
    "dos_syn_flood": "Inondation SYN (DoS)",
    "malware_beacon": "Balise malware suspectée",
    "ransomware_smb_spread": "Propagation ransomware via SMB",
}


def strip_severity_prefix(title: str) -> str:
    """Supprime un éventuel préfixe de criticité hérité du type `[FAIBLE] `."""
    return SEVERITY_TITLE_PREFIX_RE.sub("", title).strip()


def _extract_probe_description(donnees_brutes: dict[str, Any] | None) -> tuple[str | None, str | None]:
    """Extrait (description lisible, identifiant de règle) depuis les données brutes Wazuh ou Suricata."""
    if not isinstance(donnees_brutes, dict):
        return None, None

    rule = donnees_brutes.get("rule")
    if isinstance(rule, dict):
        desc = rule.get("description")
        if isinstance(desc, str) and desc.strip():
            rule_id = str(rule["id"]).strip() if rule.get("id") is not None else None
            return desc.strip().rstrip("."), rule_id

    alert_sig = donnees_brutes.get("alert")
    if isinstance(alert_sig, dict):
        sig = alert_sig.get("signature")
        if isinstance(sig, str) and sig.strip():
            return sig.strip(), None

    return None, None


def humanize_event_label(type_evenement: str, donnees_brutes: dict[str, Any] | None = None) -> str:
    """Transforme un `type_evenement` technique en libellé lisible pour l'analyste."""
    cleaned = type_evenement.strip()
    known = KNOWN_EVENT_LABELS.get(cleaned.lower())
    if known:
        return known

    probe_desc, rule_id = _extract_probe_description(donnees_brutes)
    if probe_desc:
        if rule_id and f"règle wazuh {rule_id}" not in probe_desc.lower():
            return f"{probe_desc} (règle Wazuh {rule_id})"
        return probe_desc

    match = WAZUH_SLUG_RE.match(cleaned)
    if match:
        rule_id, slug_part = match.groups()
        words = slug_part.replace("_", " ").strip()
        if words:
            readable = words[0].upper() + words[1:]
            return f"{readable} (règle Wazuh {rule_id})"
        return f"Alerte Wazuh (règle {rule_id})"

    if "_" in cleaned:
        words = cleaned.replace("_", " ").strip()
        if words:
            return words[0].upper() + words[1:]

    return cleaned


def build_incident_title(
    type_evenement: str,
    ressource_concernee: str,
    donnees_brutes: dict[str, Any] | None = None,
    *,
    max_length: int = 255,
) -> str:
    """Construit un titre d'incident sans préfixe de criticité redondant et borné à `max_length`."""
    label = humanize_event_label(type_evenement, donnees_brutes)
    suffix = f" sur {ressource_concernee.strip()}"
    if len(label) + len(suffix) <= max_length:
        return f"{label}{suffix}"
    budget = max(1, max_length - len(suffix) - 1)
    return f"{label[:budget].rstrip()}…{suffix}"[:max_length]
