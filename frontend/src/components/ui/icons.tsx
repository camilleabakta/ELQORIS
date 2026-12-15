import type { SVGProps } from "react";

const base: SVGProps<SVGSVGElement> = {
  width: 18, height: 18, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
};
type P = SVGProps<SVGSVGElement>;

export const IncidentsIcon = (p: P) => <svg {...base} {...p}><path d="M3 5h14M3 10h14M3 15h9" /></svg>;
export const ApprovalIcon = (p: P) => <svg {...base} {...p}><path d="M10 2.5l6.5 2.6v4.7c0 3.8-2.7 6.4-6.5 7.7-3.8-1.300-6.500-3.900-6.500-7.700V5.100z" /><path d="M7 10l2.200 2.200L13.200 8" /></svg>;
export const PolicyIcon = (p: P) => <svg {...base} {...p}><path d="M3 6h14M3 14h14" /><circle cx="7" cy="6" r="2" fill="currentColor" stroke="none" /><circle cx="13" cy="14" r="2" fill="currentColor" stroke="none" /></svg>;
export const ChartIcon = (p: P) => <svg {...base} {...p}><path d="M3 16V9M8.500 16V4M14 16v-5M18 16H2" /></svg>;
export const ReportIcon = (p: P) => <svg {...base} {...p}><path d="M5 2.500h6.500L16 7v10.500H5z" /><path d="M11.500 2.500V7H16M8 11h5M8 14h5" /></svg>;
export const MenuIcon = (p: P) => <svg {...base} {...p}><path d="M3 5.500h14M3 10h14M3 14.500h14" /></svg>;
export const SunIcon = (p: P) => <svg {...base} {...p}><circle cx="10" cy="10" r="3.500" /><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.300 4.300l1.400 1.400M14.300 14.300l1.400 1.400M4.300 15.700l1.400-1.400M14.300 5.700l1.400-1.400" /></svg>;
export const MoonIcon = (p: P) => <svg {...base} {...p}><path d="M16.500 11.500A6.500 6.500 0 118.500 3.500a5.200 5.200 0 008 8z" /></svg>;
export const LogoutIcon = (p: P) => <svg {...base} {...p}><path d="M8 3H4.500v14H8M12.500 6.500L16 10l-3.500 3.500M16 10H8" /></svg>;
export const SortIcon = ({ dir, ...p }: P & { dir?: "asc" | "desc" }) => (
  <svg {...base} width={12} height={12} {...p}>
    <path d="M10 3l4.500 5.500h-9z" opacity={dir === "asc" ? 1 : 0.35} fill="currentColor" stroke="none" />
    <path d="M10 17l-4.500-5.500h9z" opacity={dir === "desc" ? 1 : 0.35} fill="currentColor" stroke="none" />
  </svg>
);
export const ChevronLeft = (p: P) => <svg {...base} {...p}><path d="M12 4l-6 6 6 6" /></svg>;
export const ChevronRight = (p: P) => <svg {...base} {...p}><path d="M8 4l6 6-6 6" /></svg>;
