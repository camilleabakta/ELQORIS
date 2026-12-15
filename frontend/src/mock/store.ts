import type {
  Alert, AllowedAction, ApprovalDecision, DashboardStats, ApprovalRequest, ApprovalStatus, RiskLevel, AnomalyFactor, AuditEntry, Incident, IncidentActionRequest, IncidentDetail,
  IncidentStatus, ResourceContext, Severity, TimelineEvent,
} from "../api/generated/model";
import type { ResponsePolicy } from "../api/policies";
import { bandOf, buildIncidents, MOCK_NOW } from "./incidents";

// ATTENTION : tout ce fichier SIMULE le backend (machine d'états, approbation requise, audit).
// Le front réel n'en reprend rien : il affiche `allowed_actions` et le statut renvoyés par l'API.

export const db: Incident[] = buildIncidents();
const ASSIGNABLE = ["S. Martin", "A. Benali", "C. Dupont", "M. Okafor"];
const SEV_ORDER: Severity[] = ["info", "low", "medium", "high", "critical"];
const num = (id: string) => Number(id.replace(/\D/g, ""));

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EVENT_BY_TECHNIQUE: Record<string, string> = {
  T1219: "Outil d'accès à distance détecté", "T1071.001": "Trafic C2 sur HTTPS", "T1048.003": "Requêtes DNS anormales",
  "T1003.001": "Accès à la mémoire de lsass.exe", "T1021.002": "Connexion SMB administrative", "T1569.002": "Création d'un service distant",
  "T1567.002": "Transfert vers un stockage cloud", "T1547.001": "Clé de registre Run modifiée", "T1059.001": "PowerShell encodé",
  T1027: "Commande obscurcie", T1572: "Tunnel sortant détecté", "T1110.001": "Échecs d'authentification répétés",
  "T1562.001": "Service antivirus arrêté", "T1053.005": "Tâche planifiée créée", T1046: "Balayage de ports",
  "T1560.001": "Archive chiffrée créée", T1078: "Connexion hors horaires",
};

export function alertsFor(i: Incident): Alert[] {
  const r = rng(num(i.id));
  const events = i.mitre_techniques?.length ? i.mitre_techniques.map((t) => EVENT_BY_TECHNIQUE[t] ?? "Événement système") : ["Événement système"];
  const t0 = Date.parse(i.created_at);
  return Array.from({ length: i.alert_count }, (_, k) => {
    const sev = r() > 0.75 ? SEV_ORDER[Math.max(0, SEV_ORDER.indexOf(i.severity) - 1)] : i.severity;
    // score de l'alerte : autour de celui de l'incident, jamais en dehors de 0-100
    const score = Math.max(0, Math.min(100, Math.round(i.anomaly_score + (r() - 0.5) * 40)));
    return {
      id: `ALR-${num(i.id) * 100 + k}`,
      anomaly_score: score,
      anomaly_band: bandOf(score),
      source: r() > 0.8 ? (i.source === "wazuh" ? "suricata" : "wazuh") : i.source,
      timestamp: new Date(t0 + k * (5_000 + r() * 20_000)).toISOString(),
      event_type: events[Math.floor(r() * events.length)],
      severity: sev,
      resource: i.resource,
    };
  });
}

// journal et chronologie ajoutés par les actions de la session (en plus de ceux dérivés du statut)
const extraAudit = new Map<string, AuditEntry[]>();
const extraTimeline = new Map<string, TimelineEvent[]>();

const REACHED: Record<IncidentStatus, number> = { new: 0, qualified: 1, pending_approval: 2, in_progress: 2, resolved: 3, closed: 4 };

function steps(i: Incident) {
  const t0 = Date.parse(i.created_at);
  const who = i.assignee ?? ASSIGNABLE[num(i.id) % ASSIGNABLE.length];
  const at = (m: number) => new Date(t0 + m * 60_000).toISOString();
  const n = REACHED[i.status];
  const list: { ts: string; actor: string; kind: TimelineEvent["kind"]; text: string; result: AuditEntry["result"] }[] = [
    { ts: at(0), actor: "Moteur de corrélation", kind: "system", text: `${i.alert_count} alertes corrélées, incident créé`, result: "success" },
    { ts: at(1), actor: "Module IA", kind: "system", text: `Score d'anomalie calculé : ${i.anomaly_score}/100`, result: "success" },
  ];
  if (n >= 1) list.push({ ts: at(12), actor: who, kind: "analyst", text: "Incident qualifié", result: "success" });
  if (n >= 2) list.push({ ts: at(25), actor: who, kind: "analyst", text: i.status === "pending_approval" ? "Réponse demandée, en attente d'approbation" : "Réponse lancée", result: i.status === "pending_approval" ? "pending" : "success" });
  if (n >= 3) list.push({ ts: at(80), actor: who, kind: "analyst", text: "Incident résolu", result: "success" });
  if (n >= 4) list.push({ ts: at(95), actor: who, kind: "analyst", text: "Incident clos", result: "success" });
  return list;
}

export function auditFor(i: Incident): AuditEntry[] {
  const base = steps(i).map((s, k) => ({ id: `AUD-${num(i.id)}-${k}`, actor: s.actor, action: s.text, timestamp: s.ts, result: s.result }));
  return [...base, ...(extraAudit.get(i.id) ?? [])].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

function timelineFor(i: Incident): TimelineEvent[] {
  const first = alertsFor(i)[0];
  const alertEv: TimelineEvent = { id: "first-alert", timestamp: i.created_at, kind: "alert", title: `Première alerte ${first.source === "wazuh" ? "Wazuh" : "Suricata"} : ${first.event_type}` };
  const rest = steps(i).map((s, k) => ({ id: `ev-${k}`, timestamp: s.ts, kind: s.kind, title: s.text, actor: s.kind === "analyst" ? s.actor : null }));
  return [alertEv, ...rest, ...(extraTimeline.get(i.id) ?? [])].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

function allowedFor(i: Incident): AllowedAction[] {
  const sensitive = i.severity === "critical" || i.severity === "high";
  switch (i.status) {
    case "new": return [{ action: "qualify", requires_approval: false }, { action: "assign", requires_approval: false }];
    case "qualified": return [{ action: "assign", requires_approval: false }, { action: "launch_response", requires_approval: sensitive }];
    case "in_progress": return [{ action: "assign", requires_approval: false }, { action: "resolve", requires_approval: false }];
    case "resolved": return [{ action: "close", requires_approval: false }];
    default: return []; // en attente d'approbation (F5) ou clos
  }
}

function contextFor(i: Incident): ResourceContext {
  const r = rng(num(i.id) + 7);
  const n = num(i.id);
  const t = i.mitre_techniques ?? [];
  const iocs: ResourceContext["iocs"] = [];
  if (t.some((x) => ["T1219", "T1071.001", "T1572", "T1567.002", "T1048.003"].includes(x))) {
    iocs.push({ type: "ip", value: `198.51.100.${10 + (n % 200)}` }, { type: "domain", value: `update-check-${n % 90}.example.net` });
  }
  if (t.some((x) => ["T1219", "T1547.001", "T1059.001", "T1003.001"].includes(x))) {
    iocs.push({ type: "sha256", value: Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("") });
  }
  const win = i.resource.startsWith("poste") || i.resource.startsWith("srv-ad");
  return {
    host: i.resource,
    ip: `10.20.${n % 40}.${10 + (n % 200)}`,
    os: win ? "Windows 11" : i.resource.startsWith("srv") ? "Debian 12" : null,
    user: ["m.leroy", "s.petit", "svc-backup", "admin.sys"][n % 4],
    iocs,
  };
}

function factorsFor(i: Incident): AnomalyFactor[] {
  const r = rng(num(i.id) + 3);
  const labels = ["Volume sortant inhabituel", "Horaire atypique", "Destination rare", "Fréquence des événements", "Comportement du compte"];
  const raw = labels.slice(0, 4).map(() => 0.2 + r());
  const sum = raw.reduce((a, b) => a + b, 0);
  const out = labels.slice(0, 4).map((label, k) => ({ label, contribution: Math.round((raw[k] / sum) * 100) }));
  return out.sort((a, b) => b.contribution - a.contribution);
}

function explanationFor(i: Incident, f: AnomalyFactor[]): string {
  const lead = { high: "Comportement très inhabituel pour cette ressource.", moderate: "Comportement en partie inhabituel.", low: "Comportement proche de la normale." }[i.anomaly_band];
  const top = f.slice(0, 2).map((x) => `« ${x.label.toLowerCase()} » (${x.contribution} %)`).join(" et ");
  return `${lead} Le score vient surtout de ${top}.\n\nRecommandation : Qualifier l'activité sur ${i.resource} et vérifier les indicateurs associés avant confinement.`;
}

// Tests : remet le « backend » simulé dans son état initial.
export function resetStore() {
  db.splice(0, db.length, ...buildIncidents());
  mockPolicies.splice(0, mockPolicies.length, ...INITIAL_POLICIES.map((p) => ({ ...p })));
  extraAudit.clear();
  extraTimeline.clear();
}

export function detailFor(i: Incident): IncidentDetail {
  const factors = factorsFor(i);
  return { ...i, anomaly_explanation: explanationFor(i, factors), allowed_actions: allowedFor(i), assignable_to: ASSIGNABLE, anomaly_factors: factors, resource_context: contextFor(i), timeline: timelineFor(i) };
}

export function act(i: Incident, req: IncidentActionRequest): { ok: true } | { ok: false; detail: string } {
  const allowed = allowedFor(i).find((a) => a.action === req.action);
  if (!allowed) return { ok: false, detail: "Action non autorisée dans l'état actuel." };
  if (req.action === "assign" && !req.assignee) return { ok: false, detail: "Un responsable est requis." };

  const actor = "Analyste SOC";
  let text = "";
  switch (req.action) {
    case "qualify": i.status = "qualified"; text = "Incident qualifié"; break;
    case "assign": i.assignee = req.assignee; text = `Incident assigné à ${req.assignee}`; break;
    case "launch_response":
      i.status = allowed.requires_approval ? "pending_approval" : "in_progress";
      text = allowed.requires_approval ? "Réponse demandée, en attente d'approbation" : "Réponse lancée"; break;
    case "resolve": i.status = "resolved"; text = "Incident résolu"; break;
    case "close": i.status = "closed"; text = "Incident clos"; break;
  }
  const ts = new Date().toISOString();
  const pending = i.status === "pending_approval";
  extraAudit.set(i.id, [...(extraAudit.get(i.id) ?? []), { id: `AUD-${Date.now()}`, actor, action: text, timestamp: ts, result: pending ? "pending" : "success" }]);
  extraTimeline.set(i.id, [...(extraTimeline.get(i.id) ?? []), { id: `ev-${Date.now()}`, timestamp: ts, kind: "analyst", title: text, actor }]);
  return { ok: true };
}

// ---- Approbations (SIMULÉ : le backend décide de l'action demandée, du risque et du statut résultant) ----

const ISOLATE = ["T1021.002", "T1569.002", "T1547.001", "T1059.001", "T1562.001", "T1053.005", "T1560.001"];

export function approvalFor(i: Incident, status: ApprovalStatus = "pending", justification: string | null = null): ApprovalRequest {
  const t = i.mitre_techniques ?? [];
  const n = num(i.id);
  let action = "Isoler l'hôte du réseau";
  let target = i.resource;
  let risk: RiskLevel = "high";
  if (t.includes("T1003.001")) {
    action = "Réinitialiser les identifiants du compte";
    target = `compte ${contextFor(i).user}`;
  } else if (!t.some((x) => ISOLATE.includes(x))) {
    action = "Bloquer l'adresse IP sur le pare-feu";
    target = `198.51.100.${10 + (n % 200)}`;
    risk = "medium";
  }
  return {
    id: `APR-${n}`,
    action, target, risk_level: risk, status, justification,
    incident_id: i.id,
    incident_title: i.title,
    severity: i.severity,
    requested_by: i.assignee ?? ASSIGNABLE[n % ASSIGNABLE.length],
    requested_at: new Date(Date.parse(i.created_at) + 25 * 60_000).toISOString(),
    anomaly_score: i.anomaly_score,
    anomaly_band: i.anomaly_band,
  };
}

const SEV_RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };

export const pendingApprovals = (): ApprovalRequest[] =>
  db.filter((i) => i.status === "pending_approval").map((i) => approvalFor(i))
    .sort((a, b) => SEV_RANK[b.severity] - SEV_RANK[a.severity] || a.requested_at.localeCompare(b.requested_at));

export const incidentByApproval = (id: string) => db.find((i) => `APR-${num(i.id)}` === id);

export function decide(i: Incident, decision: ApprovalDecision, justification: string, actor: string) {
  const approved = decision === "approve";
  i.status = approved ? "in_progress" : "qualified";
  const text = `Réponse ${approved ? "approuvée" : "refusée"}. Justification : ${justification}`;
  const ts = new Date().toISOString();
  extraAudit.set(i.id, [...(extraAudit.get(i.id) ?? []), { id: `AUD-${Date.now()}`, actor, action: text, timestamp: ts, result: "success" }]);
  extraTimeline.set(i.id, [...(extraTimeline.get(i.id) ?? []), { id: `ev-${Date.now()}`, timestamp: ts, kind: "analyst", title: text, actor }]);
  return approvalFor(i, approved ? "approved" : "refused", justification);
}

// ---- Tableau de bord (SIMULÉ : le backend calcule ces agrégats) ----

const DAY = 86_400_000;
const OPEN = (i: Incident) => i.status !== "resolved" && i.status !== "closed";

export function statsFor(days: number): DashboardStats {
  const since = MOCK_NOW - days * DAY;
  const rows = db.filter((i) => Date.parse(i.created_at) >= since);
  const open = rows.filter(OPEN);
  const done = rows.filter((i) => !OPEN(i));
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

  const sevs: Severity[] = ["critical", "high", "medium", "low", "info"];
  const stats: IncidentStatus[] = ["new", "qualified", "pending_approval", "in_progress", "resolved", "closed"];
  const byDay = new Map<string, number>();
  for (let d = days - 1; d >= 0; d--) byDay.set(new Date(MOCK_NOW - d * DAY).toISOString().slice(0, 10), 0);
  for (const i of rows) {
    const k = i.created_at.slice(0, 10);
    if (byDay.has(k)) byDay.set(k, byDay.get(k)! + 1);
  }
  const perResource = new Map<string, number>();
  for (const i of rows) perResource.set(i.resource, (perResource.get(i.resource) ?? 0) + 1);

  return {
    days,
    totals: {
      open: open.length,
      critical: open.filter((i) => i.severity === "critical").length,
      pending_approval: rows.filter((i) => i.status === "pending_approval").length,
      mttr_minutes: avg(done.map((i) => 60 + (num(i.id) % 5) * 25)),
      avg_anomaly_score: avg(open.map((i) => i.anomaly_score)),
    },
    by_severity: sevs.map((severity) => ({ severity, count: rows.filter((i) => i.severity === severity).length })),
    by_status: stats.map((status) => ({ status, count: rows.filter((i) => i.status === status).length })),
    timeline: [...byDay].map(([date, count]) => ({ date, count })),
    top_resources: [...perResource].map(([resource, count]) => ({ resource, count })).sort((a, b) => b.count - a.count || a.resource.localeCompare(b.resource)).slice(0, 6),
    recent: [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5),
  };
}

const INITIAL_POLICIES: ResponsePolicy[] = [
  {
    id: "pol-1",
    name: "Isolation hôte sur activité C2 / Ransomware",
    description: "Isole la machine compromise via EDR/Shuffle ; approbation administrateur obligatoire.",
    is_active: true,
    priority: 5,
    match_source: null,
    match_event_type: "c2_communication",
    min_severity: "high",
    action_type: "isolate_host",
    shuffle_workflow_id: "wf-isolate-endpoint",
    risk_level: "high",
    requires_approval: true,
    verification_check: "Vérifier l'isolation réseau effective de l'hôte concerné",
    created_at: new Date(MOCK_NOW - 10 * DAY).toISOString(),
    updated_at: new Date(MOCK_NOW - 10 * DAY).toISOString(),
  },
  {
    id: "pol-2",
    name: "Blocage IP automatique sur brute-force SSH",
    description: "Bloque l'IP source via Shuffle sur alerte Wazuh ssh_brute_force de criticité moyenne ou plus.",
    is_active: true,
    priority: 10,
    match_source: "wazuh",
    match_event_type: "ssh_brute_force",
    min_severity: "medium",
    action_type: "block_source_ip",
    shuffle_workflow_id: "wf-block-ip-firewall",
    risk_level: "low",
    requires_approval: false,
    verification_check: "Vérifier que l'IP source est présente dans la liste de blocage pare-feu",
    created_at: new Date(MOCK_NOW - 10 * DAY).toISOString(),
    updated_at: new Date(MOCK_NOW - 10 * DAY).toISOString(),
  },
];

export const mockPolicies: ResponsePolicy[] = INITIAL_POLICIES.map((p) => ({ ...p }));
