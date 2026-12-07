// Monogramme officiel (redessiné en SVG d'après le logo fourni, à remplacer par le fichier d'origine). Les couleurs suivent les tokens :
// citron et corail fixes, barres sombres en `--text` (graphite sur fond clair, ivoire sur fond sombre).
export const MARK = {
  viewBox: "0 0 40 35",
  shapes: [
    { d: "M 1.0 17.5 L 11.8 2.5 Q 13.0 0.0 16.0 0.0 L 25.0 0.0 Q 30.5 0.5 33.0 5.0 L 22.5 7.2 L 14.0 7.8 Z", fill: "var(--signal)" },
    { d: "M 12.5 17.5 L 16.5 11.5 Q 17.5 10.5 19.0 10.5 L 39.5 10.5 L 34.0 17.0 Q 33.2 17.8 31.5 17.8 Z", fill: "var(--text)" },
    { d: "M 20.0 25.0 L 40.0 25.0 L 34.5 31.0 Q 33.8 31.8 32.0 31.8 L 26.5 31.8 Z", fill: "var(--text)" },
    { d: "M 3.0 22.0 Q 3.5 20.5 5.5 20.0 L 12.0 18.0 Q 13.5 17.5 14.5 19.0 L 18.5 26.0 Q 22.0 32.5 29.0 33.5 L 22.0 35.0 Q 15.0 35.0 10.5 30.5 Q 5.5 26.5 3.0 22.0 Z", fill: "var(--accent)" },
  ],
} as const;

/** `lockup` : version vitrine (symbole | mot-symbole fin et large, comme sur la planche de marque). */
export function Logo({ lockup = false }: { lockup?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <svg width="34" height="30" viewBox={MARK.viewBox} role="img" aria-label="ELQORIS">
        {MARK.shapes.map((s) => <path key={s.d} d={s.d} fill={s.fill} />)}
      </svg>
      {lockup && <span aria-hidden className="h-7 w-px bg-line" />}
      <span className={lockup ? "font-display text-xl font-light uppercase tracking-[0.24em]" : "font-display text-lg font-semibold tracking-wide"}>ELQORIS</span>
    </span>
  );
}
