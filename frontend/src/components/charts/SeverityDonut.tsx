import { useReducedMotion } from "framer-motion";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import type { SeverityCount } from "../../api/generated/model";
import { SeverityChip, severityColor, severityLabel } from "../ui/SeverityChip";

// Donut + légende. La légende est la lecture principale : forme + libellé + effectif + part, jamais la couleur seule.
export function SeverityDonut({ data }: { data: SeverityCount[] }) {
  const reduce = useReducedMotion();
  const total = data.reduce((a, d) => a + d.count, 0);
  const summary = data.filter((d) => d.count > 0).map((d) => `${d.count} ${severityLabel(d.severity).toLowerCase()}`).join(", ");
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative h-40 w-40 shrink-0" role="img" aria-label={`Répartition des ${total} incidents par criticité : ${summary || "aucun"}. Détail dans la liste à côté.`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={total ? data.filter((d) => d.count > 0) : [{ severity: "info", count: 1 }]}
              dataKey="count" nameKey="severity" innerRadius="62%" outerRadius="100%"
              startAngle={90} endAngle={-270} stroke="var(--panel)" strokeWidth={2}
              isAnimationActive={!reduce} animationDuration={240}
            >
              {(total ? data.filter((d) => d.count > 0) : [{ severity: "info" as const }]).map((d) => (
                <Cell key={d.severity} fill={total ? severityColor(d.severity) : "var(--border)"} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl font-semibold leading-none tabular-nums">{total}</span>
          <span className="mt-1 text-xs text-fg-2">incidents</span>
        </div>
      </div>
      <ul className="flex min-w-[180px] flex-1 flex-col gap-2">
        {data.map((d) => (
          <li key={d.severity} className="flex items-center justify-between gap-3 text-sm">
            <SeverityChip severity={d.severity} />
            <span className="tabular-nums">
              <span className="font-medium">{d.count}</span>
              <span className="ml-2 text-fg-2">{total ? Math.round((d.count / total) * 100) : 0} %</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
