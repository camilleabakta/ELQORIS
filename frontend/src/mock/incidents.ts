import type { AlertSource, AnomalyBand, Incident, IncidentStatus, Severity } from "../api/generated/model";

// Données fictives (menaces RAT / exfiltration, techniques MITRE ATT&CK). Générées de façon déterministe.
type Tpl = { title: string; severity: Severity; source: AlertSource; resource: (n: number) => string; mitre: string[] };

const TEMPLATES: Tpl[] = [
  { title: "Balise C2 d'un RAT vers 185.220.101.47", severity: "critical", source: "suricata", resource: (n) => `poste-fin-${n}`, mitre: ["T1219", "T1071.001"] },
  { title: "Exfiltration DNS volumineuse", severity: "critical", source: "suricata", resource: (n) => `srv-fin-${n}`, mitre: ["T1048.003"] },
  { title: "Dump de la mémoire LSASS", severity: "critical", source: "wazuh", resource: (n) => `srv-ad-${n}`, mitre: ["T1003.001"] },
  { title: "Mouvement latéral via SMB (PsExec)", severity: "critical", source: "wazuh", resource: (n) => `srv-app-${n}`, mitre: ["T1021.002", "T1569.002"] },
  { title: "Transfert vers un stockage cloud externe", severity: "high", source: "suricata", resource: (n) => `poste-rh-${n}`, mitre: ["T1567.002"] },
  { title: "Persistance par clé Run (AsyncRAT suspecté)", severity: "high", source: "wazuh", resource: (n) => `poste-compta-${n}`, mitre: ["T1547.001", "T1219"] },
  { title: "Exécution PowerShell encodée", severity: "high", source: "wazuh", resource: (n) => `poste-dev-${n}`, mitre: ["T1059.001", "T1027"] },
  { title: "Tunnel SSH inversé sortant", severity: "high", source: "suricata", resource: (n) => `srv-web-${n}`, mitre: ["T1572"] },
  { title: "Brute force SSH", severity: "high", source: "wazuh", resource: (n) => `srv-db-${n}`, mitre: ["T1110.001"] },
  { title: "Antivirus désactivé", severity: "high", source: "wazuh", resource: (n) => `poste-compta-${n}`, mitre: ["T1562.001"] },
  { title: "Tâche planifiée suspecte créée", severity: "medium", source: "wazuh", resource: (n) => `srv-app-${n}`, mitre: ["T1053.005"] },
  { title: "Scan de ports interne", severity: "medium", source: "suricata", resource: (n) => `poste-rh-${n}`, mitre: ["T1046"] },
  { title: "Archive chiffrée volumineuse sur un partage", severity: "medium", source: "wazuh", resource: (n) => `srv-fichiers-${n}`, mitre: ["T1560.001"] },
  { title: "Connexion hors horaires, compte admin", severity: "medium", source: "wazuh", resource: (n) => `admin-${n}`, mitre: ["T1078"] },
  { title: "Certificat TLS expiré sur la passerelle VPN", severity: "low", source: "suricata", resource: (n) => `vpn-gw-${n}`, mitre: [] },
  { title: "Échec de mise à jour des signatures", severity: "info", source: "suricata", resource: (n) => `ids-${n}`, mitre: [] },
];

// Simule la décision du backend : le front affiche la bande renvoyée, il ne la calcule pas.
export const bandOf = (score: number): AnomalyBand => (score >= 80 ? "high" : score >= 50 ? "moderate" : "low");

export const MOCK_NOW = Date.parse("2026-12-05T14:00:00Z");

const ASSIGNEES = ["S. Martin", "A. Benali", "C. Dupont", "M. Okafor", null, null];
const STATUSES: IncidentStatus[] = ["new", "new", "qualified", "qualified", "pending_approval", "in_progress", "in_progress", "resolved", "closed"];

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SCORE_RANGE: Record<Severity, [number, number]> = { critical: [82, 98], high: [60, 85], medium: [35, 65], low: [10, 35], info: [2, 15] };

export function buildIncidents(count = 48): Incident[] {
  const r = rng(2041);
  const now = MOCK_NOW;
  return Array.from({ length: count }, (_, i) => {
    const t = TEMPLATES[Math.floor(r() * TEMPLATES.length)];
    const status = t.severity === "info" || t.severity === "low" ? (r() > 0.5 ? "resolved" : "new") : STATUSES[Math.floor(r() * STATUSES.length)];
    const [lo, hi] = SCORE_RANGE[t.severity];
    const score = Math.round(lo + r() * (hi - lo));
    return {
      id: `INC-${2100 - i}`,
      title: t.title,
      severity: t.severity,
      status,
      source: t.source,
      resource: t.resource(1 + Math.floor(r() * 9)),
      anomaly_score: score,
      anomaly_band: bandOf(score),
      alert_count: 1 + Math.floor(r() * 60),
      assignee: status === "new" ? null : ASSIGNEES[Math.floor(r() * ASSIGNEES.length)],
      mitre_techniques: t.mitre,
      created_at: new Date(now - i * 3_600_000 * (2 + r() * 8)).toISOString(), // ~12 jours d'historique
    };
  });
}
