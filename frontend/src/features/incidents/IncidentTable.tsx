import { Link, useLocation, useNavigate } from "react-router-dom";
import type { Incident } from "../../api/generated/model";
import { AnomalyScore } from "../../components/ui/AnomalyScore";
import { SeverityChip } from "../../components/ui/SeverityChip";
import { SortIcon } from "../../components/ui/icons";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { PAGE_SIZE, type SortKey } from "./useIncidentQuery";

const fmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

type Props = {
  items?: Incident[];
  loading: boolean;
  sort: SortKey;
  order: "asc" | "desc";
  onSort: (key: SortKey) => void;
};

function SortableTh({ label, k, sort, order, onSort }: { label: string; k: SortKey } & Pick<Props, "sort" | "order" | "onSort">) {
  const active = sort === k;
  return (
    <th scope="col" aria-sort={active ? (order === "asc" ? "ascending" : "descending") : "none"} className="px-4 py-3 text-left font-medium">
      <button type="button" onClick={() => onSort(k)} className="inline-flex items-center gap-1.5 rounded hover:text-fg">
        {label}
        <SortIcon dir={active ? order : undefined} />
      </button>
    </th>
  );
}

const Th = ({ children }: { children: string }) => <th scope="col" className="px-4 py-3 text-left font-medium">{children}</th>;

export function IncidentTable({ items, loading, sort, order, onSort }: Props) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const state = { from: search }; // le fil d'ariane du détail ramène à la même vue filtrée
  return (
    <div role="region" aria-label="Liste des incidents" tabIndex={0} className="overflow-x-auto rounded-lg border border-line bg-panel">
      <table className="w-full min-w-[960px] border-collapse text-sm">
        <thead className="border-b border-line text-xs text-fg-2">
          <tr>
            <SortableTh label="Criticité" k="severity" sort={sort} order={order} onSort={onSort} />
            <Th>Incident</Th>
            <Th>Source et ressource</Th>
            <Th>Statut</Th>
            <SortableTh label="Score IA" k="anomaly_score" sort={sort} order={order} onSort={onSort} />
            <Th>Affecté à</Th>
            <SortableTh label="Détecté" k="created_at" sort={sort} order={order} onSort={onSort} />
          </tr>
        </thead>
        <tbody aria-busy={loading}>
          {loading
            ? Array.from({ length: PAGE_SIZE }, (_, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  {[88, 260, 150, 150, 90, 80, 100].map((w, j) => (
                    <td key={j} className="px-4 py-4"><div className="skeleton h-4" style={{ width: w }} /></td>
                  ))}
                </tr>
              ))
            : items?.map((i) => (
                <tr
                  key={i.id}
                  onClick={() => navigate(`/incidents/${i.id}`, { state })}
                  className="cursor-pointer border-b border-line transition-colors duration-fast ease-out last:border-0 hover:bg-bg"
                >
                  <td className="whitespace-nowrap px-4 py-3">
                    <SeverityChip severity={i.severity} pulse={i.severity === "critical" && i.status !== "resolved" && i.status !== "closed"} />
                  </td>
                  <td className="max-w-[340px] px-4 py-3 [overflow-wrap:anywhere]">
                    <Link to={`/incidents/${i.id}`} state={state} className="block rounded font-medium [overflow-wrap:anywhere] hover:underline">{i.title}</Link>
                    <span className="mt-0.5 block font-mono text-xs text-fg-2 [overflow-wrap:anywhere]">
                      {i.id}
                      {i.mitre_techniques?.length ? ` · ${i.mitre_techniques.join(", ")}` : ""}
                    </span>
                  </td>
                  <td className="max-w-[200px] px-4 py-3 [overflow-wrap:anywhere]">
                    <span className="block capitalize">{i.source}</span>
                    <span className="mt-0.5 block font-mono text-xs text-fg-2 [overflow-wrap:anywhere]">{i.resource}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3"><StatusBadge status={i.status} /></td>
                  <td className="whitespace-nowrap px-4 py-3"><AnomalyScore score={i.anomaly_score} band={i.anomaly_band} /></td>
                  <td className="max-w-[160px] px-4 py-3 text-fg-2 [overflow-wrap:anywhere]">{i.assignee ?? "Non affecté"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-fg-2">
                    <time dateTime={i.created_at}>{fmt.format(new Date(i.created_at))}</time>
                  </td>
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
}
