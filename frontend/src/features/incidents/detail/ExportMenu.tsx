import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../../components/ui/Button";

// Disclosure simple : un bouton qui déplie deux vrais liens. Échap ou clic extérieur referme.
export function ExportMenu({ incidentId }: { incidentId: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panel = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open]);

  const item = "block rounded px-3 py-2 text-sm hover:bg-bg";
  return (
    <div ref={ref} className="relative">
      <Button aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}>Exporter le rapport</Button>
      {open && (
        <ul id={panel} className="absolute right-0 z-10 mt-2 w-56 rounded-md border border-line bg-panel p-1 shadow-lg">
          <li><Link className={item} to={`/incidents/${incidentId}/report?export=pdf`}>Exporter en PDF</Link></li>
          <li><Link className={item} to={`/incidents/${incidentId}/report?export=html`}>Télécharger en HTML</Link></li>
          <li><Link className={item} to={`/incidents/${incidentId}/report`}>Aperçu seulement</Link></li>
        </ul>
      )}
    </div>
  );
}
