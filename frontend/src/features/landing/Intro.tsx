import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Logo } from "../../components/layout/Logo";
import { dur, easeOut } from "../../lib/motion";

const KEY = "elq_intro";
const DURATION = 1200; // ms : durée minimale ; l'intro attend aussi les polices, sans jamais dépasser MAX
const MAX = 2400; // ms

/** L'intro ne se joue qu'une fois par session, jamais en mouvement réduit ni en test. */
export const shouldPlayIntro = () => {
  try {
    if (import.meta.env.MODE === "test") return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    return !sessionStorage.getItem(KEY);
  } catch {
    return false;
  }
};

/** Écran d'amorçage : pluie de « 0 1 » et compteur, puis rideau droit. Décoratif (aria-hidden) ; « Passer » au clavier. */
export function Intro({ onDone }: { onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pct, setPct] = useState(0);

  const done = () => {
    try { sessionStorage.setItem(KEY, "1"); } catch { /* stockage indisponible : l'intro rejouera */ }
    onDone();
  };

  useEffect(() => {
    const t0 = performance.now();
    let raf = 0, fontsReady = false;
    // chargement réel : on précharge la scène 3D et on attend les polices pendant que l'intro joue
    void import("./three-scenes").catch(() => undefined);
    void document.fonts?.ready.then(() => { fontsReady = true; });
    const tick = (t: number) => {
      const el = t - t0;
      // le compteur plafonne à 99 % tant que les polices ne sont pas prêtes
      const p = Math.min(fontsReady || el > MAX ? 1 : 0.99, el / DURATION);
      setPct(Math.round(p * 100));
      if (p < 1) raf = requestAnimationFrame(tick);
      else setTimeout(done, 180);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // pluie binaire : les traînées s'estompent par destination-out, la couleur vient du token (classe text-brand)
  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const size = 26;
    c.width = c.offsetWidth;
    c.height = c.offsetHeight;
    const drops = Array.from({ length: Math.ceil(c.width / size) }, () => Math.random() * -20);
    ctx.fillStyle = getComputedStyle(c).color;
    ctx.font = `${size - 6}px ${getComputedStyle(c).fontFamily}`;
    let raf = 0, last = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 45) return;
      last = t;
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = getComputedStyle(c).color;
      drops.forEach((y, i) => {
        ctx.fillText(Math.random() > 0.5 ? "1" : "0", i * size, y * size);
        drops[i] = y * size > c.height && Math.random() > 0.96 ? 0 : y + 1;
      });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <motion.div
      aria-hidden="true"
      data-theme="dark"
      className="fixed inset-0 z-50 bg-bg text-fg"
      initial={{ clipPath: "polygon(0 0,100% 0,100% 100%,0 100%)" }}
      exit={{ clipPath: "polygon(100% 0,100% 0,100% 100%,100% 100%)" }}
      transition={{ duration: dur.slow * 2, ease: easeOut }}
    >
      <div className="absolute inset-0 overflow-hidden" style={{ perspective: "600px" }}><canvas ref={canvas} className="absolute inset-x-0 bottom-0 h-[160%] w-full font-mono text-brand opacity-40" style={{ transform: "rotateX(58deg)", transformOrigin: "50% 100%" }} /></div>
      <div className="relative flex h-full flex-col items-center justify-center gap-8">
        <Logo lockup />
        <p className="font-display text-[clamp(4rem,14vw,9rem)] font-light leading-none tabular-nums">{pct}<span className="text-accent">%</span></p>
        <p className="font-mono text-[11px] text-fg-2">Initialisation du SOC /</p>
      </div>
      <button type="button" aria-hidden={false} aria-label="Passer l'animation d'introduction" onClick={done} className="absolute bottom-6 right-6 min-h-11 cursor-pointer border border-line px-4 font-mono text-[11px] text-fg-2 hover:text-fg">
        Passer
      </button>
    </motion.div>
  );
}
