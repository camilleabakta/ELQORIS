import { keepPreviousData } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useGetDashboardStats } from "../../api/generated/dashboard/dashboard";
import { GetDashboardStatsDays } from "../../api/generated/model";
import { IncidentsAreaChart } from "../../components/charts/IncidentsAreaChart";
import { SeverityDonut } from "../../components/charts/SeverityDonut";
import { ErrorState } from "../../components/ui/ErrorState";
import { Button } from "../../components/ui/Button";
import { KpiTile } from "../../components/ui/KpiTile";
import { Panel } from "../../components/ui/Panel";
import { RecentIncidents, StatusBars, TopResources } from "./Breakdowns";

const WINDOWS = Object.values(GetDashboardStatsDays);
const fmtMttr = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`);

function Skeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Chargement du tableau de bord">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-28 rounded-lg" />)}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="skeleton h-80 rounded-lg" /><div className="skeleton h-80 rounded-lg" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="skeleton h-64 rounded-lg" /><div className="skeleton h-64 rounded-lg" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [sp, setSp] = useSearchParams();
  const asked = Number(sp.get("days"));
  const days = (WINDOWS as number[]).includes(asked) ? (asked as GetDashboardStatsDays) : GetDashboardStatsDays.NUMBER_14;
  const query = useGetDashboardStats({ days }, { query: { placeholderData: keepPreviousData } });
  const s = query.data?.data;
  const setDays = (d: number) => setSp(d === 14 ? {} : { days: String(d) });
  const empty = s && s.by_severity.every((x) => x.count === 0);

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Tableau de bord</h1>
          <p className="mt-1 text-sm text-fg-2" aria-live="polite">Incidents détectés sur les {days} derniers jours</p>
        </div>
        <div role="group" aria-label="Période affichée" className="flex gap-2">
          {WINDOWS.map((d) => (
            <Button key={d} aria-pressed={d === days} onClick={() => setDays(d)} className={d === days ? "border-fg font-semibold" : ""}>
              {d} jours
            </Button>
          ))}
        </div>
      </div>

      {query.isError ? (
        <ErrorState error={query.error} what="les statistiques" onRetry={() => query.refetch()} />
      ) : !s ? (
        <Skeleton />
      ) : empty ? (
        <div className="rounded-lg border border-line bg-panel p-8 text-center">
          <p className="font-medium">Aucun incident détecté sur les {days} derniers jours.</p>
          {days < 30 ? <Button className="mt-4" onClick={() => setDays(30)}>Afficher 30 jours</Button> : <Link to="/incidents" className="mt-4 inline-block underline">Voir tous les incidents</Link>}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            <KpiTile label="Incidents ouverts" value={s.totals.open} />
            <KpiTile label="Critiques ouverts" value={s.totals.critical} to="/incidents?severity=critical" toLabel="Voir les critiques" />
            <KpiTile label="En attente d'approbation" value={s.totals.pending_approval} to="/approvals" toLabel="Ouvrir la file" />
            <KpiTile label="Délai moyen de résolution" value={s.totals.mttr_minutes ?? null} format={fmtMttr} />
            <KpiTile label="Score IA moyen (ouverts)" value={s.totals.avg_anomaly_score ?? null} format={(n) => `${n}/100`} />
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Panel title="Incidents détectés par jour"><IncidentsAreaChart data={s.timeline} /></Panel>
            <Panel title="Par criticité"><SeverityDonut data={s.by_severity} /></Panel>
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Panel title="Par statut"><StatusBars data={s.by_status} /></Panel>
            <Panel title="Ressources les plus touchées" aside="Ouvre la liste filtrée"><TopResources data={s.top_resources} /></Panel>
          </div>

          <Panel title="Incidents récents" aside={<Link to="/incidents" className="underline hover:text-fg">Voir tout</Link>}>
            <RecentIncidents items={s.recent} />
          </Panel>
        </>
      )}
    </div>
  );
}
