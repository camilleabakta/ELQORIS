import { useReducedMotion } from "framer-motion";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DailyCount } from "../../api/generated/model";
import { SrTable } from "../ui/SrTable";

const day = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit" });
const dayLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

const tick = { fill: "var(--text-2)", fontSize: 12 };

export function IncidentsAreaChart({ data }: { data: DailyCount[] }) {
  const reduce = useReducedMotion();
  const total = data.reduce((a, d) => a + d.count, 0);
  const peak = data.reduce((m, d) => (d.count > m.count ? d : m), data[0]);
  return (
    <>
      <div
        className="h-60 w-full"
        role="img"
        aria-label={`Incidents détectés par jour sur ${data.length} jours : ${total} au total${peak ? `, pic de ${peak.count} le ${dayLong.format(at(peak.date))}` : ""}. Tableau équivalent ci-dessous.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={(d: string) => day.format(at(d))} tick={tick} stroke="var(--border)" tickLine={false} minTickGap={24} />
            <YAxis allowDecimals={false} tick={tick} stroke="var(--border)" tickLine={false} width={40} />
            <Tooltip
              cursor={{ stroke: "var(--text-2)" }}
              contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text)" }}
              labelStyle={{ color: "var(--text-2)" }}
              itemStyle={{ color: "var(--text)" }}
              labelFormatter={(d: string) => dayLong.format(at(d))}
              formatter={(v: number) => [v, "Incidents"]}
            />
            <Area
              type="monotone" dataKey="count" stroke="var(--text)" strokeWidth={2}
              fill="var(--signal)" fillOpacity={0.25}
              isAnimationActive={!reduce} animationDuration={240}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <SrTable
        caption="Incidents détectés par jour"
        headers={["Jour", "Incidents"]}
        rows={data.map((d) => [dayLong.format(at(d.date)), d.count])}
      />
    </>
  );
}
