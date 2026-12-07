import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { dur, easeOut } from "../../lib/motion";

// Count-up au premier rendu ; ensuite, une mise à jour glisse vers la nouvelle valeur.
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const text = useTransform(mv, (v) => format(Math.round(v)));
  const first = useRef(true);
  useEffect(() => {
    if (reduce) { mv.set(value); return; }
    const c = animate(mv, value, { duration: first.current ? dur.countup : dur.base, ease: easeOut });
    first.current = false;
    return () => c.stop();
  }, [value, reduce, mv]);
  return (
    <>
      <motion.span aria-hidden="true">{text}</motion.span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

type Props = {
  label: string;
  /** null = pas de donnée (ex. aucun incident résolu) */
  value: number | null;
  format?: (n: number) => string;
  to?: string;
  toLabel?: string;
};

export function KpiTile({ label, value, format = String, to, toLabel }: Props) {
  return (
    <div className="flex flex-col rounded-lg border border-line bg-panel p-4">
      <p className="text-sm text-fg-2">{label}</p>
      <p className="mt-2 font-display text-4xl font-semibold tabular-nums leading-none">
        {value === null ? <span aria-label="Non disponible">—</span> : <CountUp value={value} format={format} />}
      </p>
      {to && (
        <Link to={to} className="mt-3 w-fit rounded text-sm text-fg-2 underline hover:text-fg">{toLabel ?? "Voir"}</Link>
      )}
    </div>
  );
}
