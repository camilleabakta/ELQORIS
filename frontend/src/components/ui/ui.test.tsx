import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/errors";
import type { Severity, IncidentStatus } from "../../api/generated/model";
import { buildIncidents } from "../../mock/incidents";
import { approvalFor, db } from "../../mock/store";
import { IncidentTable } from "../../features/incidents/IncidentTable";
import { renderUi } from "../../test/render";
import { AnomalyGauge } from "./AnomalyGauge";
import { AnomalyScore } from "./AnomalyScore";
import { ApprovalCard } from "./ApprovalCard";
import { ErrorState } from "./ErrorState";
import { KpiTile } from "./KpiTile";
import { RiskMeter } from "./RiskMeter";
import { SeverityChip } from "./SeverityChip";
import { StatusBadge } from "./StatusBadge";

describe("SeverityChip", () => {
  const labels: Record<Severity, string> = { critical: "Critique", high: "Élevée", medium: "Moyenne", low: "Faible", info: "Info" };
  it.each(Object.entries(labels))("%s s'affiche avec son libellé, la forme étant décorative", (sev, label) => {
    const { container } = render(<SeverityChip severity={sev as Severity} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
  it("chaque criticité a une forme différente (jamais la couleur seule)", () => {
    const shapes = (Object.keys(labels) as Severity[]).map((s) => render(<SeverityChip severity={s} />).container.querySelector("svg")!.innerHTML.replace(/var\(--[a-z-]+\)/g, ""));
    expect(new Set(shapes).size).toBe(5);
  });
});

describe("StatusBadge", () => {
  const labels: Record<IncidentStatus, string> = { new: "Nouveau", qualified: "Qualifié", pending_approval: "En attente d'approbation", in_progress: "En cours", resolved: "Résolu", closed: "Clos" };
  it.each(Object.entries(labels))("%s → %s", (status, label) => {
    render(<StatusBadge status={status as IncidentStatus} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe("AnomalyScore", () => {
  it("compact : valeur, bande en toutes lettres et nom accessible complet", () => {
    render(<AnomalyScore score={85} band="high" />);
    expect(screen.getByRole("img", { name: "Score d'anomalie 85 sur 100, anomalie forte" })).toBeInTheDocument();
    expect(screen.getByText("anomalie forte")).toBeInTheDocument();
  });
  it("micro : pas de libellé visible, mais le même nom accessible", () => {
    render(<AnomalyScore score={55} band="moderate" variant="micro" />);
    expect(screen.getByRole("img", { name: "Score d'anomalie 55 sur 100, anomalie modérée" })).toBeInTheDocument();
    expect(screen.queryByText("anomalie modérée")).not.toBeInTheDocument();
  });
  it("borne le score entre 0 et 100", () => {
    render(<><AnomalyScore score={140} band="high" /><AnomalyScore score={-5} band="low" /></>);
    expect(screen.getByRole("img", { name: "Score d'anomalie 100 sur 100, anomalie forte" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Score d'anomalie 0 sur 100, anomalie faible" })).toBeInTheDocument();
  });
  it("jauge : nom accessible et libellé de bande", () => {
    render(<AnomalyGauge score={30} band="low" />);
    expect(screen.getByRole("img", { name: "Score d'anomalie 30 sur 100, anomalie faible" })).toBeInTheDocument();
    expect(screen.getByText("Anomalie faible")).toBeInTheDocument();
  });
});

describe("RiskMeter", () => {
  it.each([["low", "Risque faible"], ["medium", "Risque moyen"], ["high", "Risque élevé"]] as const)("%s", (level, label) => {
    render(<RiskMeter level={level} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe("KpiTile", () => {
  it("expose la valeur finale aux lecteurs d'écran et formate", () => {
    render(<KpiTile label="Score moyen" value={42} format={(n) => `${n}/100`} />);
    expect(screen.getByText("42/100", { selector: ".sr-only" })).toBeInTheDocument();
  });
  it("sans donnée : tiret avec nom « Non disponible »", () => {
    render(<KpiTile label="Délai moyen" value={null} />);
    expect(screen.getByLabelText("Non disponible")).toHaveTextContent("—");
  });
  it("lien optionnel vers la vue détaillée", () => {
    renderUi(<KpiTile label="Critiques" value={3} to="/incidents?severity=critical" toLabel="Voir les critiques" />);
    expect(screen.getByRole("link", { name: "Voir les critiques" })).toHaveAttribute("href", "/incidents?severity=critical");
  });
});

describe("ApprovalCard", () => {
  const approval = approvalFor(db.find((i) => i.severity === "critical") ?? db[0]);
  const setup = (props: Partial<Parameters<typeof ApprovalCard>[0]> = {}) => {
    const onDecide = vi.fn();
    renderUi(<ApprovalCard approval={approval} canDecide busy={false} onDecide={onDecide} {...props} />);
    return onDecide;
  };

  it.each([["Approuver"], ["Refuser"]])("« %s » sans justification : bloqué, erreur annoncée, focus sur le champ", async (name) => {
    const onDecide = setup();
    await userEvent.click(screen.getByRole("button", { name }));
    expect(onDecide).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Saisissez une justification");
    const field = screen.getByLabelText("Justification (obligatoire)");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveFocus();
  });
  it("une justification d'espaces ne compte pas", async () => {
    const onDecide = setup();
    await userEvent.type(screen.getByLabelText("Justification (obligatoire)"), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Approuver" }));
    expect(onDecide).not.toHaveBeenCalled();
  });
  it.each([["Approuver", "approve"], ["Refuser", "refuse"]])("« %s » avec justification envoie %s (texte nettoyé)", async (name, decision) => {
    const onDecide = setup();
    await userEvent.type(screen.getByLabelText("Justification (obligatoire)"), "  Périmètre vérifié ");
    await userEvent.click(screen.getByRole("button", { name }));
    expect(onDecide).toHaveBeenCalledWith(decision, "Périmètre vérifié");
  });
  it("lecture seule : ni champ ni boutons de décision", () => {
    setup({ canDecide: false });
    expect(screen.queryByLabelText(/Justification/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approuver|Refuser/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Seul un administrateur/)).toBeInTheDocument();
  });
  it("occupé : boutons désactivés ; erreur de l'API affichée", () => {
    setup({ busy: true, error: "La décision n'a pas été enregistrée." });
    expect(screen.getByRole("button", { name: "Approuver" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Refuser" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("n'a pas été enregistrée");
  });
});

describe("IncidentTable", () => {
  const items = buildIncidents(3);
  const base = { items, loading: false, sort: "created_at" as const, order: "desc" as const };

  it("une ligne par incident, en-têtes de colonnes réels", () => {
    renderUi(<IncidentTable {...base} onSort={() => {}} />);
    expect(screen.getAllByRole("columnheader")).toHaveLength(7);
    expect(screen.getAllByRole("row")).toHaveLength(1 + items.length);
    expect(screen.getByRole("link", { name: items[0].title })).toHaveAttribute("href", `/incidents/${items[0].id}`);
  });
  it("tri : aria-sort sur la colonne active, le bouton demande le tri de sa clé", async () => {
    const onSort = vi.fn();
    renderUi(<IncidentTable {...base} sort="anomaly_score" order="asc" onSort={onSort} />);
    expect(screen.getByRole("columnheader", { name: /Score IA/ })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByRole("columnheader", { name: /Détecté/ })).toHaveAttribute("aria-sort", "none");
    await userEvent.click(within(screen.getByRole("columnheader", { name: /Criticité/ })).getByRole("button"));
    expect(onSort).toHaveBeenCalledWith("severity");
  });
  it("chargement : lignes squelettes, tbody occupé", () => {
    renderUi(<IncidentTable {...base} items={undefined} loading onSort={() => {}} />);
    expect(screen.getAllByRole("rowgroup")[1]).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("réseau : alerte avec « Réessayer » qui relance", async () => {
    const onRetry = vi.fn();
    renderUi(<ErrorState error={new ApiError(0, "network")} what="les incidents" onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Impossible de charger les incidents.");
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
  it("404 : « n'existe pas » et lien de repli, pas de bouton Réessayer", () => {
    renderUi(<ErrorState error={new ApiError(404, "not_found")} what="l'incident INC-1" onRetry={() => {}} back={{ to: "/incidents", label: "Retour à la liste" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("L'incident INC-1 n'existe pas.");
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retour à la liste" })).toHaveAttribute("href", "/incidents");
  });
  it("403 : message d'accès, sans relance", () => {
    renderUi(<ErrorState error={new ApiError(403, "forbidden")} what="les demandes" onRetry={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Accès non autorisé.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
  it("endpoint pas livré : message dédié ; 5xx : message générique sans détail technique", () => {
    const { unmount } = renderUi(<ErrorState error={new ApiError(501, "unavailable")} what="les statistiques" onRetry={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("pas encore disponible");
    unmount();
    renderUi(<ErrorState error={new ApiError(500, "server")} what="les statistiques" onRetry={() => {}} />);
    expect(screen.getByRole("alert")).not.toHaveTextContent(/500|API|server/);
  });
});
