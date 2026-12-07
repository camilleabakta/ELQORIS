import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import { useLocation, useOutlet } from "react-router-dom";
import { easeOut } from "../lib/motion";

const inOut = [0.65, 0, 0.35, 1] as const;

/**
 * Transition entre la landing, le login et l'application : deux panneaux chauds (citron puis corail) balaient l'écran
 * et la nouvelle page se révèle en douceur. Les changements de page à l'intérieur de l'application n'en déclenchent pas
 * (la barre latérale reste en place). Aucune transition au premier affichage ni en mouvement réduit.
 */
export function PageTransition() {
  const outlet = useOutlet();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const key = ["/", "/login", "/mentions-legales"].includes(pathname) ? pathname : "app";
  const ready = useRef(false);
  useEffect(() => { ready.current = true; }, []);
  const swap = ready.current && !reduce;

  return (
    <>
      <motion.div key={key} initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: swap ? 0.4 : 0, ease: easeOut }}>
        {outlet}
      </motion.div>
      <AnimatePresence>
        {swap && (
          <>
            {(["bg-brand", "bg-accent"] as const).map((c, i) => (
              <motion.div
                key={`${key}-${c}`}
                aria-hidden
                className={`pointer-events-none fixed inset-0 z-[100] ${c}`}
                initial={{ x: "-101%" }}
                animate={{ x: ["-101%", "0%", "101%"] }}
                transition={{ duration: 0.9, times: [0, 0.45, 1], ease: inOut, delay: i * 0.08 }}
              />
            ))}
          </>
        )}
      </AnimatePresence>
    </>
  );
}
