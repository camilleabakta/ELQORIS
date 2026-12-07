import type { RiskLevel } from "../../api/generated/model";

// Niveau de risque de l'ACTION (pas la sévérité de l'incident) : neutre, lu par le libellé et le nombre de segments.
const META: Record<RiskLevel, { label: string; n: number }> = {
  low: { label: "Risque faible", n: 1 },
  medium: { label: "Risque moyen", n: 2 },
  high: { label: "Risque élevé", n: 3 },
};

export function RiskMeter({ level }: { level: RiskLevel }) {
  const { label, n } = META[level];
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span className="flex gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((k) => <span key={k} className={`h-3 w-2 -skew-x-12 rounded-[1px] ${k <= n ? "bg-fg" : "bg-line"}`} />)}
      </span>
      {label}
    </span>
  );
}
