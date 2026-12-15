import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import type { Incident, ResourceCount, StatusCount } from "../../api/generated/model";
import { SeverityChip } from "../../components/ui/SeverityChip";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { fmtDateTime } from "../../lib/format";
import { dur, easeOut } from "../../lib/motion";

// Barre horizontale : transform seulement. Tracée au montage, glisse vers la nouvelle valeur ensuite.
function Bar({ ratio }: { ratio: number }) {
  return (
    <span className="block h-2 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
      <motion.span
        className="block h-full w-full origin-left rounded-full bg-fg"
        initial={{ scaleX: 0 }} animate={{ scaleX: ratio }} transition={{ duration: dur.slow, ease: easeOut }}
      />
    </span>
  );
}

export function StatusBars({ data }: { data: StatusCount[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <ul className="flex flex-col gap-3">
      {data.map((d) => (
        <li key={d.status} className="flex items-center gap-3">
          <span className="w-52 shrink-0"><StatusBadge status={d.status} /></span>
          <Bar ratio={d.count / max} />
          <span className="w-8 text-right font-mono text-sm tabular-nums">{d.count}</span>
        </li>
      ))}
    </ul>
  );
}

export function TopResources({ data }: { data: ResourceCount[] }) {
  if (data.length === 0) return <p className="text-sm text-fg-2">Aucune ressource touchée sur cette période.</p>;
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <ul className="flex flex-col gap-1">
      {data.map((d) => (
        <li key={d.resource}>
          <Link
            to={`/incidents?resource=${encodeURIComponent(d.resource)}`}
            aria-label={`${d.resource} : ${d.count} incident${d.count > 1 ? "s" : ""}. Voir la liste filtrée.`}
            className="flex items-center gap-3 rounded-md px-2 py-2 transition-colors duration-fast ease-out hover:bg-bg"
          >
            <span className="w-40 shrink-0 truncate font-mono text-sm" title={d.resource}>{d.resource}</span>
            <Bar ratio={d.count / max} />
            <span className="w-8 text-right font-mono text-sm tabular-nums">{d.count}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RecentIncidents({ items }: { items: Incident[] }) {
  return (
    <div role="region" aria-label="Incidents récents" tabIndex={0} className="-m-4 overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead className="text-xs text-fg-2">
          <tr className="border-b border-line">
            <th scope="col" className="px-4 py-2 text-left font-medium">Criticité</th>
            <th scope="col" className="px-4 py-2 text-left font-medium">Incident</th>
            <th scope="col" className="px-4 py-2 text-left font-medium">Statut</th>
            <th scope="col" className="px-4 py-2 text-left font-medium">Détecté</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} className="border-b border-line last:border-0">
              <td className="whitespace-nowrap px-4 py-2.5"><SeverityChip severity={i.severity} /></td>
              <td className="max-w-[440px] px-4 py-2.5 [overflow-wrap:anywhere]">
                <Link to={`/incidents/${i.id}`} className="rounded font-medium [overflow-wrap:anywhere] hover:underline">{i.title}</Link>
                <span className="ml-2 inline-block font-mono text-xs text-fg-2 [overflow-wrap:anywhere]">{i.id}</span>
              </td>
              <td className="whitespace-nowrap px-4 py-2.5"><StatusBadge status={i.status} /></td>
              <td className="whitespace-nowrap px-4 py-2.5 text-fg-2"><time dateTime={i.created_at}>{fmtDateTime.format(new Date(i.created_at))}</time></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
