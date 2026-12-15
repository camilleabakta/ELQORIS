import { useId, type ReactNode } from "react";

export function Panel({ title, aside, children, className = "" }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`min-w-0 rounded-lg border border-line bg-panel ${className}`}>
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id={id} className="text-base font-semibold">{title}</h2>
        {aside && <span className="text-xs text-fg-2">{aside}</span>}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}
