import type { AnomalyBand } from "../../api/generated/model";

// Bande d'anomalie : décidée par l'API, distincte de la criticité (autre mot, autre glyphe en paliers, pas de couleur de sévérité).
export const bandLabel: Record<AnomalyBand, string> = { low: "faible", moderate: "modérée", high: "forte" };
const LIT: Record<AnomalyBand, number> = { low: 1, moderate: 2, high: 3 };
const FILL: Record<AnomalyBand, string> = {
  low: "color-mix(in srgb, var(--text) 35%, transparent)",
  moderate: "color-mix(in srgb, var(--text) 65%, transparent)",
  high: "var(--text)",
};

/** Trois paliers croissants, 1 à 3 allumés selon la bande. */
export function BandGlyph({ band }: { band: AnomalyBand }) {
  return (
    <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
      {[4, 8, 12].map((h, k) => (
        <rect key={h} x={k * 5} y={12 - h} width="3.5" height={h} rx="0.5" fill={k < LIT[band] ? "var(--text)" : "var(--border)"} />
      ))}
    </svg>
  );
}

type Props = { score: number; band: AnomalyBand; variant?: "compact" | "micro" };

/** compact : valeur + jauge + bande (tableaux, en-têtes). micro : valeur + glyphe (lignes d'alertes). */
export function AnomalyScore({ score, band, variant = "compact" }: Props) {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  return (
    <span className="inline-flex items-center gap-2" role="img" aria-label={`Score d'anomalie ${s} sur 100, anomalie ${bandLabel[band]}`}>
      <span className={`${variant === "micro" ? "w-6" : "w-7"} text-right font-mono text-sm tabular-nums ${band === "high" ? "font-semibold" : ""}`}>{s}</span>
      {variant === "compact" && (
        <span className="h-1.5 w-14 overflow-hidden rounded-full bg-line">
          <span className="block h-full w-full origin-left rounded-full" style={{ transform: `scaleX(${s / 100})`, backgroundColor: FILL[band] }} />
        </span>
      )}
      <BandGlyph band={band} />
      {variant === "compact" && <span className="whitespace-nowrap text-xs text-fg-2">anomalie {bandLabel[band]}</span>}
    </span>
  );
}
