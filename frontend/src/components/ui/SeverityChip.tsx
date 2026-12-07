import { motion, useReducedMotion } from "framer-motion";
import type { Severity } from "../../api/generated/model";

// Couleur (forme) + libellé + forme distincte : jamais la couleur seule. Le libellé reste en --text.
const META: Record<Severity, { label: string; color: string; shape: "diamond" | "triangle" | "square" | "circle" | "ring" }> = {
  critical: { label: "Critique", color: "var(--sev-critical)", shape: "diamond" },
  high: { label: "Élevée", color: "var(--sev-high)", shape: "triangle" },
  medium: { label: "Moyenne", color: "var(--sev-medium)", shape: "square" },
  low: { label: "Faible", color: "var(--sev-low)", shape: "circle" },
  info: { label: "Info", color: "var(--sev-info)", shape: "ring" },
};

export const severityLabel = (s: Severity) => META[s].label;
export const severityColor = (s: Severity) => META[s].color;

function Shape({ shape, color }: { shape: (typeof META)[Severity]["shape"]; color: string }) {
  const common = { fill: color, stroke: "none" } as const;
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      {shape === "diamond" && <path d="M6 0.5l5.500 5.500L6 11.500.5 6z" {...common} />}
      {shape === "triangle" && <path d="M6 1l5.500 10h-11z" {...common} />}
      {shape === "square" && <rect x="1.500" y="1.500" width="9" height="9" rx="1" {...common} />}
      {shape === "circle" && <circle cx="6" cy="6" r="4.500" {...common} />}
      {shape === "ring" && <circle cx="6" cy="6" r="4" fill="none" stroke={color} strokeWidth="1.500" />}
    </svg>
  );
}

/** Forme seule (rapport imprimé, N&B) : currentColor par défaut. */
export function SeverityGlyph({ severity, color = "currentColor" }: { severity: Severity; color?: string }) {
  return <Shape shape={META[severity].shape} color={color} />;
}

export function SeverityChip({ severity, pulse = false }: { severity: Severity; pulse?: boolean }) {
  const { label, color, shape } = META[severity];
  const reduce = useReducedMotion();
  const animate = pulse && !reduce;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-medium text-fg"
      style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)` }}
    >
      <motion.span
        className="inline-flex"
        animate={animate ? { opacity: [1, 0.35, 1] } : undefined}
        transition={animate ? { duration: 2, repeat: Infinity, ease: "easeOut" } : undefined}
      >
        <Shape shape={shape} color={color} />
      </motion.span>
      {label}
    </span>
  );
}
