import { delay, http, HttpResponse } from "msw";
import { API_BASE } from "../api/mutator";
import type { ApprovalDecisionRequest, ApprovalDecisionResult, Incident, IncidentActionRequest, IncidentPage, LoginRequest, LoginResponse, Severity, User } from "../api/generated/model";
import type { PolicyCreateInput, PolicyUpdateInput, ResponsePolicy } from "../api/policies";
import { act, alertsFor, auditFor, db, decide, detailFor, incidentByApproval, mockPolicies, pendingApprovals, statsFor } from "./store";

const RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };
const notFound = () => HttpResponse.json({ detail: "Incident introuvable." }, { status: 404 });
const find = (id: unknown) => db.find((i) => i.id === id);

// Comptes de démonstration (mock uniquement). Le vrai backend gère utilisateurs et mots de passe.
const ACCOUNTS: Record<string, { password: string; user: User }> = {
  admin: { password: "admin-demo", user: { username: "admin", display_name: "Karim Haddad", role: "admin" } },
  analyste: { password: "analyste-demo", user: { username: "analyste", display_name: "Sarah Martin", role: "analyst" } },
};
const userFromToken = (req: Request) => {
  const name = req.headers.get("Authorization")?.replace("Bearer mock-jwt-", "");
  return name ? ACCOUNTS[name]?.user : undefined;
};

// Pannes simulées pour tester F9 : localStorage.elq_fault = "<statut|network|slow|html>[:<préfixe de route>]", ex. "500:/dashboard".
// Retirer : localStorage.removeItem("elq_fault"). Mock uniquement.
const fault = http.all(`${API_BASE}/*`, async ({ request }) => {
  const [kind, prefix] = (localStorage.getItem("elq_fault") ?? "").split(":");
  const path = new URL(request.url).pathname.slice(API_BASE.length);
  if (!kind || path.startsWith("/auth") || (prefix && !path.startsWith(prefix))) return;
  if (kind === "network") return HttpResponse.error();
  if (kind === "slow") { await delay("infinite"); return; }
  if (kind === "html") return new HttpResponse("<html>Not Found</html>", { status: 404, headers: { "Content-Type": "text/html" } });
  if (kind === "422") return HttpResponse.json({ detail: [{ loc: ["body", "justification"], msg: "Justification trop courte." }] }, { status: 422 });
  return HttpResponse.json({ detail: "Erreur simulée" }, { status: Number(kind) });
});

export const handlers = [
  fault,
  http.post(`${API_BASE}/auth/login`, async ({ request }) => {
    const body = (await request.json()) as LoginRequest;
    const acc = ACCOUNTS[body.username];
    await delay(500);
    if (!acc || acc.password !== body.password) return HttpResponse.json({ detail: "Identifiants invalides." }, { status: 401 });
    const res: LoginResponse = { access_token: `mock-jwt-${acc.user.username}`, token_type: "bearer", user: acc.user };
    return HttpResponse.json(res);
  }),

  http.post(`${API_BASE}/auth/logout`, () => new HttpResponse(null, { status: 204 })),

  http.get(`${API_BASE}/auth/me`, ({ request }) => {
    const user = userFromToken(request);
    return user ? HttpResponse.json(user) : HttpResponse.json({ detail: "Non authentifié." }, { status: 401 });
  }),

  http.get(`${API_BASE}/incidents`, async ({ request }) => {
    const q = new URL(request.url).searchParams;
    const sort = q.get("sort") ?? "created_at";
    const dir = q.get("order") === "asc" ? 1 : -1;
    const page = Math.max(1, Number(q.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(q.get("page_size") ?? 10)));

    const key = (i: Incident) => (sort === "severity" ? RANK[i.severity] : sort === "anomaly_score" ? i.anomaly_score : Date.parse(i.created_at));
    const rows = db
      .filter((i) => !q.get("severity") || i.severity === q.get("severity"))
      .filter((i) => !q.get("status") || i.status === q.get("status"))
      .filter((i) => !q.get("resource") || i.resource === q.get("resource"))
      .sort((a, b) => (key(a) - key(b)) * dir);

    await delay(350); // rend visibles les skeletons
    const body: IncidentPage = { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, page_size: pageSize };
    return HttpResponse.json(body);
  }),

  http.get(`${API_BASE}/dashboard/stats`, async ({ request }) => {
    await delay(450);
    const days = [7, 14, 30].includes(Number(new URL(request.url).searchParams.get("days"))) ? Number(new URL(request.url).searchParams.get("days")) : 14;
    return HttpResponse.json(statsFor(days));
  }),

  http.get(`${API_BASE}/approvals`, async () => {
    await delay(400);
    return HttpResponse.json(pendingApprovals());
  }),

  http.post(`${API_BASE}/approvals/:id/decision`, async ({ params, request }) => {
    await delay(500);
    const user = userFromToken(request);
    if (!user) return HttpResponse.json({ detail: "Non authentifié." }, { status: 401 });
    if (user.role !== "admin") return HttpResponse.json({ detail: "Seul un administrateur peut décider." }, { status: 403 });
    const i = incidentByApproval(String(params.id));
    if (!i) return notFound();
    const body = (await request.json()) as ApprovalDecisionRequest;
    if (!body.justification?.trim()) return HttpResponse.json({ detail: "Justification requise." }, { status: 422 });
    if (i.status !== "pending_approval") return HttpResponse.json({ detail: "Demande déjà traitée." }, { status: 409 });
    const approval = decide(i, body.decision, body.justification.trim(), user.display_name);
    return HttpResponse.json({ approval, incident: i } satisfies ApprovalDecisionResult);
  }),

  http.get(`${API_BASE}/incidents/:id`, async ({ params }) => {
    await delay(300);
    const i = find(params.id);
    return i ? HttpResponse.json(detailFor(i)) : notFound();
  }),

  http.get(`${API_BASE}/incidents/:id/alerts`, async ({ params }) => {
    await delay(500);
    const i = find(params.id);
    return i ? HttpResponse.json(alertsFor(i)) : notFound();
  }),

  http.get(`${API_BASE}/incidents/:id/audit`, async ({ params }) => {
    await delay(400);
    const i = find(params.id);
    return i ? HttpResponse.json(auditFor(i)) : notFound();
  }),

  http.post(`${API_BASE}/incidents/:id/actions`, async ({ params, request }) => {
    await delay(450);
    const i = find(params.id);
    if (!i) return notFound();
    const res = act(i, (await request.json()) as IncidentActionRequest);
    return res.ok ? HttpResponse.json(detailFor(i)) : HttpResponse.json({ detail: res.detail }, { status: 409 });
  }),

  http.get(`${API_BASE}/policies`, async ({ request }) => {
    await delay(300);
    if (!userFromToken(request)) return HttpResponse.json({ detail: "Non authentifié." }, { status: 401 });
    return HttpResponse.json([...mockPolicies].sort((a, b) => a.priority - b.priority));
  }),

  http.post(`${API_BASE}/policies`, async ({ request }) => {
    await delay(350);
    const user = userFromToken(request);
    if (!user) return HttpResponse.json({ detail: "Non authentifié." }, { status: 401 });
    if (user.role !== "admin") return HttpResponse.json({ detail: "Accès réservé aux administrateurs." }, { status: 403 });
    const body = (await request.json()) as PolicyCreateInput;
    if (mockPolicies.some((p) => p.name.toLowerCase() === body.name.trim().toLowerCase())) {
      return HttpResponse.json({ detail: "Une politique porte déjà ce nom." }, { status: 409 });
    }
    const now = new Date().toISOString();
    const created: ResponsePolicy = { ...body, id: `pol-${Date.now()}`, created_at: now, updated_at: now };
    mockPolicies.push(created);
    return HttpResponse.json(created, { status: 201 });
  }),

  http.patch(`${API_BASE}/policies/:id`, async ({ params, request }) => {
    await delay(300);
    const user = userFromToken(request);
    if (!user) return HttpResponse.json({ detail: "Non authentifié." }, { status: 401 });
    if (user.role !== "admin") return HttpResponse.json({ detail: "Accès réservé aux administrateurs." }, { status: 403 });
    const idx = mockPolicies.findIndex((p) => p.id === params.id);
    if (idx === -1) return HttpResponse.json({ detail: "Politique introuvable." }, { status: 404 });
    const patch = (await request.json()) as PolicyUpdateInput;
    mockPolicies[idx] = { ...mockPolicies[idx], ...patch, updated_at: new Date().toISOString() };
    return HttpResponse.json(mockPolicies[idx]);
  }),

  http.delete(`${API_BASE}/policies/:id`, async ({ params, request }) => {
    await delay(300);
    const user = userFromToken(request);
    if (!user) return HttpResponse.json({ detail: "Non authentifié." }, { status: 401 });
    if (user.role !== "admin") return HttpResponse.json({ detail: "Accès réservé aux administrateurs." }, { status: 403 });
    const idx = mockPolicies.findIndex((p) => p.id === params.id);
    if (idx === -1) return HttpResponse.json({ detail: "Politique introuvable." }, { status: 404 });
    mockPolicies.splice(idx, 1);
    return new HttpResponse(null, { status: 204 });
  }),
];
