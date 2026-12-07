import { motion, useInView, useReducedMotion } from "framer-motion";
import { useRef, type ReactNode } from "react";
import { dur, easeOut } from "../../lib/motion";

// Page vitrine : thème fixe. Les tokens sombre/clair existants sont réutilisés par section via data-theme.
export const btn = "inline-flex min-h-11 cursor-pointer items-center justify-center px-6 font-display text-sm font-semibold uppercase tracking-[0.08em] transition-opacity duration-fast ease-out hover:opacity-90";
export const h2 = "mt-5 font-display text-[clamp(1.875rem,4.8vw,3.75rem)] font-light uppercase leading-[1.05] tracking-[0.01em]";

export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduce ? 0 : 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }} // pas de marge : en bas de page, une marge empêcherait la révélation
      // révélation lente et douce : seule exception aux durées courtes des tokens, car elle ne répond à aucune action
      transition={{ duration: reduce ? 0 : 0.8, ease: easeOut, delay: reduce ? 0 : delay }}
    >
      {children}
    </motion.div>
  );
}

export function Eyebrow({ children, n }: { children: ReactNode; n?: number }) {
  return (
    <p className="flex items-center gap-3 font-display text-xs font-semibold text-brand">
      {n !== undefined && <span aria-hidden className="font-mono font-normal text-fg-2">0{n}</span>}
      <span aria-hidden className="text-accent">/</span>
      {children}
    </p>
  );
}

/** Ligne de titre qui monte depuis un masque (révélation au scroll). On observe le conteneur : l'élément translaté serait masqué, donc jamais « visible ». */
export function Line({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  return (
    <span ref={ref} className="block overflow-hidden pb-[0.08em]">
      <motion.span
        className="block"
        initial={false}
        animate={{ y: seen || reduce ? 0 : "105%" }}
        transition={{ duration: reduce ? 0 : dur.slow * 2, ease: easeOut, delay: reduce ? 0 : delay }}
      >
        {children}
      </motion.span>
    </span>
  );
}

export const Slash = () => <span aria-hidden className="text-accent"> /</span>;

/** Titre de section en deux lignes : la première atténuée, la seconde pleine, séparateurs « / » (esprit du site de référence). */
export function Heading({ a, b, id }: { a: string; b: string; id?: string }) {
  return (
    <h2 id={id} className={h2}>
      <Line><span className="lp-dim">{a}</span><Slash /></Line>
      <Line delay={0.08}>{b}<Slash /></Line>
    </h2>
  );
}

/** Capture réelle de l'application, dans un cadre anguleux. */
export function Screen({ src, alt, className = "", eager = false }: { src: string; alt: string; className?: string; eager?: boolean }) {
  return (
    <div className={`cut bg-line p-px ${className}`}>
      <div className="bg-bg">
        <div aria-hidden className="flex items-center gap-1.5 border-b border-line px-3 py-2">
          {["bg-accent", "bg-brand", "bg-line"].map((c) => <span key={c} className={`h-1.5 w-3 ${c}`} />)}
        </div>
        <img src={src} alt={alt} width={1440} height={900} loading={eager ? "eager" : "lazy"} decoding="async" className="block h-auto w-full" />
      </div>
    </div>
  );
}

/** Détail d'une capture (x, y, l, h en pixels de l'original 1440×900). */
export function Crop({ src, x, y, w, h, alt, className = "" }: { src: string; x: number; y: number; w: number; h: number; alt: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-bg ${className}`} style={{ aspectRatio: `${w} / ${h}` }}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="absolute left-0 top-0 max-w-none"
        style={{ width: `${(1440 / w) * 100}%`, transform: `translate(-${(x / 1440) * 100}%, -${(y / 900) * 100}%)` }}
      />
    </div>
  );
}

/* ——— icônes (trait, currentColor) ——— */
const Ico = ({ d }: { d: ReactNode }) => (
  <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square">{d}</svg>
);
export const icons = {
  detect: <Ico d={<><circle cx="12" cy="12" r="3" /><path d="M4 12a8 8 0 0 1 16 0M1.5 12a10.5 10.5 0 0 1 21 0" /></>} />,
  analyse: <Ico d={<><path d="M3 20h18M6 16l4-5 3 3 5-7" /><circle cx="18" cy="7" r="1.5" /></>} />,
  orchestrate: <Ico d={<><rect x="3" y="3" width="6" height="6" /><rect x="15" y="15" width="6" height="6" /><path d="M9 6h6a3 3 0 0 1 3 3v6" /></>} />,
  respond: <Ico d={<><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5L16 9.5" /></>} />,
  ai: <Ico d={<><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><rect x="8" y="8" width="8" height="8" /></>} />,
  cloud: <Ico d={<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5 4.8 4.8 0 0 1 17 18z" />} />,
  audit: <Ico d={<><path d="M6 3h9l4 4v14H6z" /><path d="M9 11h7M9 15h7" /></>} />,
  server: <Ico d={<><rect x="3" y="4" width="18" height="6" /><rect x="3" y="14" width="18" height="6" /><path d="M7 7h.01M7 17h.01" /></>} />,
  code: <Ico d={<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />} />,
  network: <Ico d={<><circle cx="12" cy="5" r="2" /><circle cx="5" cy="19" r="2" /><circle cx="19" cy="19" r="2" /><path d="M12 7v4M12 11l-6 6M12 11l6 6" /></>} />,
  alert: <Ico d={<><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18h.01" /></>} />,
  eye: <Ico d={<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>} />,
  lock: <Ico d={<><rect x="5" y="11" width="14" height="10" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>} />,
};

export const Arrow = () => <span aria-hidden className="transition-transform duration-base ease-out group-hover:translate-x-1">→</span>;
