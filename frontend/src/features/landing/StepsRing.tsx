import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";

type Step = { title: string; tag: string; text: string };
const STEP_DEG = 72; // 5 étapes réparties sur 360°

function RingCard({ step, i, total, rot }: { step: Step; i: number; total: number; rot: MotionValue<number> }) {
  // la carte de face est nette ; les autres reculent sous un voile (la carte reste opaque : rien ne transparaît à travers)
  const front = useTransform(rot, (r) => Math.max(0, Math.cos(((i * STEP_DEG + r) * Math.PI) / 180)));
  const veil = useTransform(front, (f) => 0.7 * (1 - f));
  const tile = i === 2 ? "bg-accent" : "bg-brand";
  return (
    <motion.li className="absolute inset-0" style={{ transform: `rotateY(${i * STEP_DEG}deg) translateZ(27rem)`, backfaceVisibility: "hidden" }}>
      {/* plaque paysage : bande de numéro à gauche, contenu à droite, barre orange en tête */}
      <div className="relative flex h-full overflow-hidden border border-line bg-panel [backface-visibility:hidden]">
        <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-accent" />
        <div aria-hidden className={`flex w-24 shrink-0 flex-col justify-between p-4 pt-5 text-on-brand ${tile}`}>
          <span className="font-display text-5xl font-light leading-none tabular-nums">0{i + 1}</span>
          <span className="font-mono text-[11px]">{i + 1} / {total}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-5 pt-6">
          <p className="flex items-center gap-2 font-mono text-[11px] text-brand"><span className="h-1.5 w-1.5 bg-accent" />{step.tag}</p>
          <h3 className="mt-2 text-xl font-semibold">{step.title}</h3>
          <p className="lp-2 mt-2 text-sm leading-relaxed">{step.text}</p>
          <div aria-hidden className="mt-auto flex gap-1 pt-4">
            {Array.from({ length: total }, (_, k) => <span key={k} className={`h-1 flex-1 ${k === i ? "bg-accent" : k < i ? "bg-brand" : "bg-line"}`} />)}
          </div>
        </div>
        <motion.span aria-hidden className="pointer-events-none absolute inset-0 bg-bg" style={{ opacity: veil }} />
      </div>
    </motion.li>
  );
}

/**
 * Carrousel 3D en anneau piloté par le scroll (« horizontal-scroll » du site de référence) :
 * la section est haute, son contenu reste collé, et le défilement vertical fait tourner l'anneau.
 * Sous lg ou en mouvement réduit : liste verticale classique (children).
 */
export function StepsRing({ steps, header, list }: { steps: Step[]; header: ReactNode; list: ReactNode }) {
  const reduce = useReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const rot = useTransform(scrollYProgress, [0.05, 0.95], [0, -STEP_DEG * (steps.length - 1)]);

  // étape de face : alimente le repère sous l'anneau
  const [active, setActive] = useState(0);
  useMotionValueEvent(rot, "change", (r) => setActive(Math.min(steps.length - 1, Math.max(0, Math.round(-r / STEP_DEG)))));

  // douce respiration : l'anneau oscille de quelques degrés et flotte légèrement, même sans défilement
  const sway = useMotionValue(-2);
  const float = useMotionValue(0);
  const rotY = useTransform([rot, sway], ([r, w]: number[]) => r + w);
  useEffect(() => {
    if (reduce) return;
    const a = animate(sway, 2, { duration: 6, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" });
    const b = animate(float, -8, { duration: 4.5, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" });
    return () => { a.stop(); b.stop(); };
  }, [reduce, sway, float]);

  return (
    <div ref={track} className={reduce ? "" : "lg:h-[320vh]"}>
      <div className={reduce ? "" : "lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-center lg:overflow-hidden"}>
        <div className="mx-auto w-full max-w-6xl px-5 py-24 lg:py-0">
          {header}
          <div className={reduce ? "" : "lg:hidden"}>{list}</div>
          {!reduce && (
            <div className="hidden lg:block" style={{ perspective: "1800px" }}>
              <motion.ol className="relative mx-auto mt-16 h-[14rem] w-[26rem]" style={{ rotateY: rotY, y: float, rotateX: -7, transformStyle: "preserve-3d" }}>
                {steps.map((s, i) => <RingCard key={s.title} step={s} i={i} total={steps.length} rot={rot} />)}
              </motion.ol>
              <ol aria-hidden className="mx-auto mt-24 grid max-w-3xl grid-cols-5 gap-px bg-line">
                {steps.map((st, k) => (
                  <li key={st.title} className={`bg-bg px-2 py-3 text-center font-display text-sm font-semibold transition-colors duration-base ease-out ${k === active ? "border-t-2 border-accent text-fg" : "lp-2 border-t-2 border-transparent"}`}>{st.title}</li>
                ))}
              </ol>
              <motion.p aria-hidden className="mt-8 text-center font-mono text-[11px] text-fg-2" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 3, ease: "easeInOut", repeat: Infinity }}>Faites défiler /</motion.p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
