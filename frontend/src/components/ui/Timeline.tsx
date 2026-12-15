import { motion, type Variants } from "framer-motion";
import type { TimelineEvent } from "../../api/generated/model";
import { fmtDateTime } from "../../lib/format";
import { dur, easeOut } from "../../lib/motion";

const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const item: Variants = { hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0, transition: { duration: dur.base, ease: easeOut } } };

// Alerte = anneau, action système ou analyste = point plein. Révélation en stagger au montage, et à l'arrivée d'un nouvel événement.
export function Timeline({ events }: { events: TimelineEvent[] }) {
  return (
    <motion.ol variants={list} initial="hidden" animate="show" className="ml-1.5 border-l border-line">
      {events.map((e) => (
        <motion.li key={e.id} variants={item} className="relative min-w-0 pb-5 pl-6 last:pb-0">
          <span
            aria-hidden="true"
            className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-fg ${e.kind === "alert" ? "bg-panel" : "bg-fg"}`}
          />
          <p className="text-sm [overflow-wrap:anywhere]">{e.title}</p>
          <p className="mt-0.5 text-xs text-fg-2">
            <time dateTime={e.timestamp} className="font-mono">{fmtDateTime.format(new Date(e.timestamp))}</time>
            {e.actor ? ` · ${e.actor}` : ""}
          </p>
        </motion.li>
      ))}
    </motion.ol>
  );
}
