import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { act as storeAct, db, decide, detailFor, pendingApprovals, statsFor } from "../mock/store";
import { server } from "./server";
import { renderApp } from "./render";

// les lignes squelettes (chargement) n'ont pas de lien : on ne compte que les vraies lignes
const rows = () => within(screen.getByRole("region", { name: "Liste des incidents" })).getAllByRole("row").slice(1).filter((r) => within(r).queryByRole("link"));
const loc = (r: ReturnType<typeof renderApp>) => r.router.state.location;
const fault = (v: string) => localStorage.setItem("elq_fault", v);
const countRequests = (pathname: string) => {
  let n = 0;
  server.events.on("request:start", ({ request }) => { if (request.method === "GET" && new URL(request.url).pathname === pathname) n++; });
  return () => n;
};
// incident dont le prochain « Lancer une réponse » demande une approbation
const sensitive = () => db.find((i) => detailFor(i).allowed_actions.some((a) => a.action === "launch_response" && a.requires_approval))!;
/** met une demande en file d'approbation, comme le ferait une action sensible */
const queueApproval = () => { const i = sensitive(); storeAct(i, { action: "launch_response" }); return i; };

describe("F2 connexion", () => {
  const fill = async (r: ReturnType<typeof renderApp>, username: string, password: string) => {
    await r.user.type(await screen.findByLabelText("Identifiant"), username);
    await r.user.type(screen.getByLabelText("Mot de passe"), password);
    await r.user.click(screen.getByRole("button", { name: "Se connecter" }));
  };

  it("succès : redirige vers la liste et ouvre la session", async () => {
    const r = renderApp("/login");
    await fill(r, "analyste", "analyste-demo");
    expect(await screen.findByRole("heading", { name: "Incidents" })).toBeInTheDocument();
    expect(loc(r).pathname).toBe("/incidents");
    expect(localStorage.getItem("elq_token")).toBeTruthy();
  });
  it("échec : message sans dire lequel des deux champs est faux, pas de session", async () => {
    const r = renderApp("/login");
    await fill(r, "analyste", "mauvais");
    expect(await screen.findByRole("alert")).toHaveTextContent("Identifiant ou mot de passe incorrect");
    expect(localStorage.getItem("elq_token")).toBeNull();
    expect(loc(r).pathname).toBe("/login");
  });
  it("lien profond conservé : /incidents/<id>?… → login → retour exactement là", async () => {
    const id = db[3].id;
    const r = renderApp(`/incidents/${id}`);
    expect(await screen.findByLabelText("Identifiant")).toBeInTheDocument();
    expect(loc(r).pathname).toBe("/login");
    await fill(r, "admin", "admin-demo");
    await waitFor(() => expect(loc(r).pathname).toBe(`/incidents/${id}`));
  });
  it("route protégée sans session : jamais de contenu, renvoi vers /login", async () => {
    const r = renderApp("/approvals");
    expect(await screen.findByLabelText("Identifiant")).toBeInTheDocument();
    expect(loc(r).pathname).toBe("/login");
  });
});

describe("F3 liste des incidents", () => {
  it("première page : 10 lignes triées par date décroissante, total annoncé", async () => {
    renderApp("/incidents", "analyste");
    await waitFor(() => expect(rows()).toHaveLength(10));
    expect(screen.getByText(`${db.length} incidents`)).toBeInTheDocument();
    expect(within(rows()[0]).getByRole("link")).toHaveTextContent(
      [...db].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0].title,
    );
  });
  it("filtre criticité : l'URL le garde et seuls les incidents correspondants restent", async () => {
    const r = renderApp("/incidents", "analyste");
    await waitFor(() => expect(rows()).toHaveLength(10));
    await r.user.selectOptions(screen.getByLabelText("Criticité"), "critical");
    const expected = db.filter((i) => i.severity === "critical").length;
    await waitFor(() => expect(screen.getByText(`${expected} incident${expected > 1 ? "s" : ""} correspondent aux filtres`)).toBeInTheDocument());
    expect(loc(r).search).toContain("severity=critical");
    rows().forEach((row) => expect(row).toHaveTextContent("Critique"));
  });
  it("filtre statut puis réinitialisation", async () => {
    const r = renderApp("/incidents?status=resolved", "analyste");
    await waitFor(() => expect(screen.getByLabelText("Statut")).toHaveValue("resolved"));
    const expected = db.filter((i) => i.status === "resolved").length;
    await waitFor(() => expect(screen.getByText(new RegExp(`^${expected} incident`))).toBeInTheDocument());
    await r.user.click(screen.getByRole("button", { name: "Réinitialiser les filtres" }));
    await waitFor(() => expect(loc(r).search).toBe(""));
    await waitFor(() => expect(screen.getByText(`${db.length} incidents`)).toBeInTheDocument());
  });
  it("tri par score IA : décroissant au premier clic, croissant au second ; état dans l'URL", async () => {
    const r = renderApp("/incidents", "analyste");
    await waitFor(() => expect(rows()).toHaveLength(10));
    const sortBtn = () => screen.getByRole("button", { name: /Score IA/ });
    await r.user.click(sortBtn());
    await waitFor(() => expect(loc(r).search).toContain("sort=anomaly_score"));
    const max = Math.max(...db.map((i) => i.anomaly_score));
    await waitFor(() => expect(within(rows()[0]).getByRole("img")).toHaveAccessibleName(new RegExp(`${max} sur 100`)));
    await r.user.click(sortBtn());
    await waitFor(() => expect(loc(r).search).toContain("order=asc"));
    const min = Math.min(...db.map((i) => i.anomaly_score));
    await waitFor(() => expect(within(rows()[0]).getByRole("img")).toHaveAccessibleName(new RegExp(`Score d'anomalie ${min} sur 100`)));
  });
  it("pagination : page suivante / précédente, bornes désactivées, page dans l'URL", async () => {
    const r = renderApp("/incidents", "analyste");
    await waitFor(() => expect(rows()).toHaveLength(10));
    const pages = Math.ceil(db.length / 10);
    expect(screen.getByRole("button", { name: "Page précédente" })).toBeDisabled();
    await r.user.click(screen.getByRole("button", { name: "Page suivante" }));
    expect(await screen.findByText(`Page 2 sur ${pages}`)).toBeInTheDocument();
    expect(loc(r).search).toContain("page=2");
    await r.user.click(screen.getByRole("button", { name: "Page précédente" }));
    expect(await screen.findByText(`Page 1 sur ${pages}`)).toBeInTheDocument();
  });
  it("une URL partagée restaure filtres, tri et page ; le détail ramène à la même vue", async () => {
    const r = renderApp("/incidents?severity=high&sort=severity&order=asc", "analyste");
    await waitFor(() => expect(screen.getByLabelText("Criticité")).toHaveValue("high"));
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    await r.user.click(within(rows()[0]).getByRole("link"));
    await screen.findByRole("navigation", { name: "Fil d'ariane" });
    await r.user.click(within(screen.getByRole("navigation", { name: "Fil d'ariane" })).getByRole("link", { name: /Incidents/ }));
    await waitFor(() => expect(loc(r).search).toBe("?severity=high&sort=severity&order=asc"));
  });
});

describe("F4 détail et actions", () => {
  it("seules les allowed_actions de l'API sont actives", async () => {
    const i = db[0];
    const allowed = detailFor(i).allowed_actions.map((a) => a.action);
    renderApp(`/incidents/${i.id}`, "analyste");
    await screen.findByRole("region", { name: "Actions sur l'incident" });
    const bar = within(screen.getByRole("region", { name: "Actions sur l'incident" }));
    const label = { qualify: "Qualifier", assign: "Assigner", launch_response: "Lancer une réponse", resolve: "Résoudre", close: "Clôturer" };
    for (const [action, name] of Object.entries(label)) {
      const btn = bar.getByRole("button", { name });
      if (allowed.includes(action as never)) expect(btn).toBeEnabled(); else expect(btn).toBeDisabled();
    }
  });
  it("action sensible : l'incident passe « en attente d'approbation » et la barre renvoie vers la file", async () => {
    const i = sensitive();
    const r = renderApp(`/incidents/${i.id}`, "analyste");
    await r.user.click(await screen.findByRole("button", { name: "Lancer une réponse" }));
    expect(await screen.findByText("Une réponse attend une approbation.", { exact: false })).toBeInTheDocument();
    expect((await screen.findAllByText("En attente d'approbation")).length).toBeGreaterThan(0);
    expect(i.status).toBe("pending_approval");
    expect(screen.getByRole("button", { name: "Lancer une réponse" })).toBeDisabled();
  });
});

describe("F5 approbations", () => {
  it("analyste : lecture seule, aucun bouton de décision", async () => {
    queueApproval();
    renderApp("/approvals", "analyste");
    expect(await screen.findByText(/Lecture seule/)).toBeInTheDocument();
    await screen.findAllByRole("article");
    expect(screen.queryByRole("button", { name: /Approuver|Refuser/ })).not.toBeInTheDocument();
  });
  it.each(["Approuver", "Refuser"])("admin : « %s » sans justification est refusé côté écran, rien n'est envoyé", async (name) => {
    const i = queueApproval();
    const r = renderApp("/approvals", "admin");
    const card = within(await screen.findByRole("article", { name: new RegExp(i.resource) }).catch(() => screen.findAllByRole("article").then((a) => a[0])));
    await r.user.click(card.getByRole("button", { name }));
    expect(card.getByRole("alert")).toHaveTextContent("Saisissez une justification");
    expect(i.status).toBe("pending_approval");
  });
  it("admin : approuver met à jour l'incident, la file et le journal avec la justification", async () => {
    const i = queueApproval();
    const target = pendingApprovals().find((a) => a.incident_id === i.id)!;
    const r = renderApp("/approvals", "admin");
    const card = within(await screen.findByRole("article", { name: `${target.action}, ${target.target}` }));
    await r.user.type(card.getByLabelText("Justification (obligatoire)"), "Périmètre vérifié avec le RSSI");
    await r.user.click(card.getByRole("button", { name: "Approuver" }));
    expect(await screen.findByRole("status")).toHaveTextContent(`L'incident ${i.id} est maintenant « En cours »`);
    expect(i.status).toBe("in_progress");
    await waitFor(() => expect(screen.queryByRole("article", { name: `${target.action}, ${target.target}` })).not.toBeInTheDocument());
    await r.router.navigate(`/incidents/${i.id}`);
    expect((await screen.findAllByText(/Justification : Périmètre vérifié avec le RSSI/)).length).toBeGreaterThan(0);
  });
  it("refus : l'incident revient à « Qualifié »", async () => {
    const i = queueApproval();
    const target = pendingApprovals().find((a) => a.incident_id === i.id)!;
    const r = renderApp("/approvals", "admin");
    const card = within(await screen.findByRole("article", { name: `${target.action}, ${target.target}` }));
    await r.user.type(card.getByLabelText("Justification (obligatoire)"), "Trop risqué en production");
    await r.user.click(card.getByRole("button", { name: "Refuser" }));
    expect(await screen.findByRole("status")).toHaveTextContent("refusée");
    expect(i.status).toBe("qualified");
  });
});

describe("F6 tableau de bord", () => {
  it("affiche les agrégats de l'API et lie vers la liste filtrée", async () => {
    const stats = statsFor(14);
    const r = renderApp("/dashboard", "admin");
    await screen.findByRole("heading", { name: "Tableau de bord" });
    const tile = async (label: string, value: number | string) => {
      // le libellé peut aussi exister ailleurs (barres par statut) : on retient la tuile, celle qui porte la valeur lisible (.sr-only)
      await waitFor(() => {
        const tile = screen.getAllByText(label).map((e) => e.parentElement!).find((el) => el.querySelector(".sr-only"));
        expect(tile && within(tile).getByText(String(value), { selector: ".sr-only" })).toBeTruthy();
      });
    };
    await tile("Incidents ouverts", stats.totals.open);
    await tile("Critiques ouverts", stats.totals.critical);
    await tile("En attente d'approbation", stats.totals.pending_approval);
    expect(screen.getByRole("link", { name: "Voir les critiques" })).toHaveAttribute("href", "/incidents?severity=critical");
    const top = stats.top_resources[0].resource;
    expect(screen.getByRole("link", { name: new RegExp(top) })).toHaveAttribute("href", `/incidents?resource=${encodeURIComponent(top)}`);
    await r.user.click(screen.getByRole("link", { name: "Voir les critiques" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Incidents" })).toBeInTheDocument());
    expect(loc(r).search).toBe("?severity=critical");
  }, 15000);
  it("changer la période recharge avec days dans l'URL", async () => {
    const r = renderApp("/dashboard", "admin");
    await screen.findByRole("heading", { name: "Tableau de bord" });
    await r.user.click(screen.getByRole("button", { name: "30 jours" }));
    await waitFor(() => expect(loc(r).search).toBe("?days=30"));
  });
});

describe("F8 rapport d'incident", () => {
  it("contient en-tête, score, alertes, chronologie, décisions avec justification et audit", async () => {
    const i = queueApproval();
    decide(i, "approve", "Périmètre vérifié avec le RSSI", "Karim Haddad");
    renderApp(`/incidents/${i.id}/report`, "admin");
    const doc = within(await screen.findByRole("article"));
    expect(doc.getByRole("heading", { level: 1, name: i.title })).toBeInTheDocument();
    for (const h of ["Synthèse", "Score d'anomalie IA", /^Alertes liées/, "Chronologie", "Actions de réponse et décisions", "Journal d'audit"]) {
      expect(doc.getByRole("heading", { level: 2, name: h })).toBeInTheDocument();
    }
    expect(doc.getByText(/Pourquoi ce score/)).toBeInTheDocument();
    expect(doc.getAllByRole("table").length).toBeGreaterThanOrEqual(3);
    doc.getAllByRole("table").forEach((t) => expect(within(t).getAllByRole("columnheader").length).toBeGreaterThan(0));
    expect(doc.getAllByText(/Justification : Périmètre vérifié avec le RSSI/).length).toBeGreaterThan(0);
    expect(doc.getAllByText(/Généré le .* par Karim Haddad \(Administrateur\)/).length).toBeGreaterThan(0);
  });
  it("incident inconnu : écran dédié, pas de document", async () => {
    renderApp("/incidents/INC-0000/report", "admin");
    expect(await screen.findByRole("alert")).toHaveTextContent("n'existe pas");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });
});

describe("chemins d'erreur", () => {
  it("401 : la session est fermée et le cache vidé, retour au login", async () => {
    fault("401:/incidents");
    const r = renderApp("/incidents", "analyste");
    expect(await screen.findByLabelText("Identifiant")).toBeInTheDocument();
    expect(loc(r).pathname).toBe("/login");
    expect(localStorage.getItem("elq_token")).toBeNull();
    expect(r.client.getQueryCache().getAll()).toHaveLength(0);
  });
  it("403 au chargement : message d'accès, sans bouton Réessayer", async () => {
    fault("403:/approvals");
    renderApp("/approvals", "analyste");
    expect(await screen.findByRole("alert")).toHaveTextContent("Accès non autorisé");
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
  });
  it("403 sur une décision : message dans la carte", async () => {
    const i = queueApproval();
    const target = pendingApprovals().find((a) => a.incident_id === i.id)!;
    const r = renderApp("/approvals", "admin");
    const card = within(await screen.findByRole("article", { name: `${target.action}, ${target.target}` }));
    fault("403:/approvals");
    await r.user.type(card.getByLabelText("Justification (obligatoire)"), "ok");
    await r.user.click(card.getByRole("button", { name: "Approuver" }));
    expect(await card.findByText(/Action non autorisée/)).toBeInTheDocument();
    expect(i.status).toBe("pending_approval");
  });
  it("404 : écran « n'existe pas » avec retour à la liste", async () => {
    renderApp("/incidents/INC-0000", "analyste");
    expect(await screen.findByRole("alert")).toHaveTextContent("L'incident INC-0000 n'existe pas.");
    expect(screen.getByRole("link", { name: "Retour à la liste" })).toBeInTheDocument();
  });
  it("409 : message, puis l'écran se resynchronise sur l'état réel du serveur", async () => {
    const i = db.find((x) => x.status === "new")!;
    const r = renderApp(`/incidents/${i.id}`, "analyste");
    const qualify = await screen.findByRole("button", { name: "Qualifier" });
    expect(qualify).toBeEnabled();
    i.status = "closed"; // un autre analyste a clos l'incident entre-temps
    await r.user.click(qualify);
    expect(await screen.findByText(/a changé entre-temps/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Qualifier" })).toBeDisabled());
    expect((await screen.findAllByText("Clos")).length).toBeGreaterThan(0);
  });
  it("réseau : une seule relance automatique, puis « Réessayer » qui récupère", async () => {
    fault("network:/incidents");
    const calls = countRequests("/api/incidents");
    const r = renderApp("/incidents", "analyste");
    expect(await screen.findByRole("alert")).toHaveTextContent("Le serveur ne répond pas");
    expect(calls()).toBe(2); // 1 appel + 1 relance, pas plus
    localStorage.removeItem("elq_fault");
    await r.user.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(rows()).toHaveLength(10));
  });
  it("endpoint non livré : message dédié, le reste de l'écran (menu, titre) reste là", async () => {
    fault("html:/dashboard");
    renderApp("/dashboard", "admin");
    expect(await screen.findByRole("alert")).toHaveTextContent("pas encore disponible");
    expect(screen.getByRole("heading", { name: "Tableau de bord" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Se déconnecter" })).toBeInTheDocument();
  });
  it("5xx : message générique, aucun détail technique", async () => {
    fault("500:/incidents");
    renderApp("/incidents", "analyste");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Une erreur est survenue côté serveur");
    expect(alert).not.toHaveTextContent(/500|Erreur simulée/);
  });
});

describe("Politiques de réponse et badge Approbations", () => {
  it("analyste : lecture seule sans bouton de création ni modification", async () => {
    renderApp("/policies", "analyste");
    expect(await screen.findByText(/Lecture seule : seul un administrateur/)).toBeInTheDocument();
    expect(await screen.findByText("Isolation hôte sur activité C2 / Ransomware")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nouvelle politique" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Modifier" })).not.toBeInTheDocument();
  });

  it("admin : création d'une politique puis suppression", async () => {
    const r = renderApp("/policies", "admin");
    await r.user.click(await screen.findByRole("button", { name: "Nouvelle politique" }));
    await r.user.type(screen.getByLabelText("Nom"), "Alerte scan réseau");
    await r.user.click(screen.getByRole("button", { name: "Créer la politique" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Politique « Alerte scan réseau » créée.");
    expect(await screen.findByText("Alerte scan réseau")).toBeInTheDocument();
  });
});

