import { useReducedMotion } from "framer-motion";
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Palette } from "./three-scenes";

const SceneCanvas = lazy(() => import("./three-scenes"));

type Kind = "crystal" | "lock" | "converge";

const hasWebGL = () => {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
};

/**
 * Hôte d'une scène react-three-fiber, chargée à la demande. Sans WebGL (ou en test) on affiche `fallback`.
 * `crystal` suit le scroll depuis le haut de page ; `lock` suit son propre passage dans la fenêtre.
 */
export function Scene3D({ kind, className = "", fallback, tags = [], tagClass, tagStyle }: { kind: Kind; className?: string; fallback?: ReactNode; tags?: string[]; tagClass?: string; tagStyle?: (i: number) => CSSProperties }) {
  const tagRefs = useRef<(HTMLElement | null)[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const reduce = !!useReducedMotion();
  const [colors, setColors] = useState<Palette | null>(null);
  const [run, setRun] = useState(true);

  useEffect(() => {
    const host = ref.current;
    if (!host || import.meta.env.MODE === "test" || !hasWebGL()) return;
    const cs = getComputedStyle(host);
    const tok = (n: string) => cs.getPropertyValue(n).trim() || "white";
    setColors({ signal: tok("--signal"), accent: tok("--accent"), text: tok("--text"), panel: tok("--panel"), sev: ["--sev-critical", "--sev-high", "--sev-medium", "--sev-low"].map(tok) });
    const io = new IntersectionObserver(([e]) => setRun(e.isIntersecting && !document.hidden));
    io.observe(host);
    return () => io.disconnect();
  }, []);

  const progress =
    kind === "crystal"
      ? () => Math.min(1, window.scrollY / (window.innerHeight * 0.9))
      : () => { const r = ref.current?.getBoundingClientRect(); return r ? Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height))) : 0; };

  return (
    <div ref={ref} aria-hidden className={className}>
      {colors ? (
        <Suspense fallback={fallback}>
          <SceneCanvas kind={kind} colors={colors} reduce={reduce} progress={progress} run={run} tagRefs={tagRefs} className="!absolute inset-0" />
        </Suspense>
      ) : fallback}
      {colors && tags.map((n, i) => (
        <span key={n} ref={(el) => { tagRefs.current[i] = el; }} style={{ opacity: 0, ...tagStyle?.(i) }} className={`pointer-events-none absolute left-0 top-0 will-change-transform ${tagClass ?? "tag flex h-10 items-center gap-2.5 border bg-panel px-4 font-display text-sm font-semibold tracking-wide"}`}>
          {!tagClass && <span className="h-1.5 w-1.5 bg-accent" />}
          {n}
        </span>
      ))}
    </div>
  );
}
