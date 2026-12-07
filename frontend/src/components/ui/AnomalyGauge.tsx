import { motion, useReducedMotion } from "framer-motion";
import type { AnomalyBand } from "../../api/generated/model";
import { dur, easeOut } from "../../lib/motion";
import { bandLabel, BandGlyph } from "./AnomalyScore";

// Jauge en arc. Animée au montage seulement (initial n'est lu qu'une fois). Neutre : pas une couleur de sévérité.
export function AnomalyGauge({ score, band }: { score: number; band: AnomalyBand }) {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const reduce = useReducedMotion();
  const arc = "M20 100 A80 80 0 0 1 180 100";
  return (
    <div className="flex flex-col items-center" role="img" aria-label={`Score d'anomalie ${s} sur 100, anomalie ${bandLabel[band]}`}>
      <svg viewBox="0 0 200 112" className="w-full max-w-[240px]" aria-hidden="true">
        <path d={arc} fill="none" stroke="var(--border)" strokeWidth="14" strokeLinecap="round" />
        <motion.path
          d={arc} fill="none" stroke="var(--text)" strokeWidth="14" strokeLinecap="round"
          pathLength={1} strokeDasharray="1"
          initial={{ strokeDashoffset: reduce ? 1 - s / 100 : 1 }}
          animate={{ strokeDashoffset: 1 - s / 100 }}
          transition={{ duration: reduce ? 0 : dur.slow, ease: easeOut }}
        />
        <text x="100" y="94" textAnchor="middle" fill="var(--text)" fontSize="38" fontWeight="600" fontFamily="var(--font-display)">{s}</text>
      </svg>
      <span className="-mt-1 text-xs text-fg-2">sur 100</span>
      <span className="mt-2 inline-flex items-center gap-2 text-sm font-medium"><BandGlyph band={band} />Anomalie {bandLabel[band]}</span>
    </div>
  );
}
