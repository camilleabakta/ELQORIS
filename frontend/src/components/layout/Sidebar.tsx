import { motion } from "framer-motion";
import { useState } from "react";
import { NavLink } from "react-router-dom";
import { useListApprovals } from "../../api/generated/approvals/approvals";
import { dur, easeOut } from "../../lib/motion";
import { ApprovalIcon, ChartIcon, IncidentsIcon, PolicyIcon } from "../ui/icons";
import { Logo } from "./Logo";

const ITEMS = [
  { to: "/dashboard", label: "Tableau de bord", Icon: ChartIcon },
  { to: "/incidents", label: "Incidents", Icon: IncidentsIcon },
  { to: "/approvals", label: "Approbations", Icon: ApprovalIcon },
  { to: "/policies", label: "Politiques", Icon: PolicyIcon },
];

export function Sidebar({ open, id }: { open: boolean; id: string }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const approvalsQuery = useListApprovals({ query: { refetchInterval: 30_000 } });
  const pendingCount = approvalsQuery.data?.data.length ?? 0;
  return (
    <aside id={id} className={`${open ? "block" : "hidden"} border-b border-line bg-panel lg:block lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r`}>
      <div className="px-5 py-5">
        <Logo />
      </div>
      <nav aria-label="Navigation principale" className="px-3 pb-4" onMouseLeave={() => setHovered(null)}>
        <ul className="flex flex-col gap-1">
          {ITEMS.map(({ to, label, Icon }) => (
            <li key={to} className="relative" onMouseEnter={() => setHovered(to)} onFocus={() => setHovered(to)} onBlur={() => setHovered(null)}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `relative flex min-h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors duration-fast ease-out active:scale-[0.98] ${
                    isActive ? "bg-bg font-semibold text-brand" : "text-fg-2 hover:text-fg"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-signal" />}
                    <Icon />
                    <span className="flex-1">{label}</span>
                    {to === "/approvals" && pendingCount > 0 && (
                      <span
                        aria-label={`${pendingCount} en attente`}
                        className="rounded-full bg-brand px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-on-brand"
                      >
                        {pendingCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
              {hovered === to && (
                <motion.span
                  layoutId="nav-underline"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 bottom-0.5 h-px bg-signal"
                  transition={{ duration: dur.base, ease: easeOut }}
                />
              )}
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
