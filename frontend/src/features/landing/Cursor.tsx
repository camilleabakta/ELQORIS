import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useEffect, useState } from "react";

/** Curseur suiveur : point immédiat + anneau à ressort qui grossit sur les liens et boutons. Souris uniquement. */
export function Cursor() {
  const reduce = useReducedMotion();
  const x = useMotionValue(-100), y = useMotionValue(-100);
  const rx = useSpring(x, { stiffness: 200, damping: 22 }), ry = useSpring(y, { stiffness: 200, damping: 22 });
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (reduce || !window.matchMedia("(pointer: fine)").matches) return;
    const move = (e: PointerEvent) => { x.set(e.clientX); y.set(e.clientY); setOver(!!(e.target as Element | null)?.closest?.("a,button,[role=tab]")); };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [reduce, x, y]);

  if (reduce) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] hidden [@media(pointer:fine)]:block">
      <motion.span className="absolute left-0 top-0 -ml-[3px] -mt-[3px] h-[6px] w-[6px] bg-[var(--signal)]" style={{ x, y }} />
      <motion.span
        className="absolute left-0 top-0 -ml-[18px] -mt-[18px] h-9 w-9 border border-[var(--signal)] transition-[transform,background-color] duration-base ease-out"
        style={{ x: rx, y: ry, rotate: 45, scale: over ? 1.7 : 1, backgroundColor: over ? "color-mix(in srgb, var(--signal) 18%, transparent)" : "transparent" }}
      />
    </div>
  );
}
