import { IncidentStatus, Severity } from "../../api/generated/model";
import { Button } from "../../components/ui/Button";
import { severityLabel } from "../../components/ui/SeverityChip";
import { statusLabel } from "../../components/ui/StatusBadge";

const selectCls = "h-9 rounded-md border border-line bg-panel px-3 text-sm text-fg hover:border-fg-2";

type Props = {
  severity?: string;
  status?: string;
  resource?: string;
  hasFilters: boolean;
  onChange: (patch: { severity?: string; status?: string; resource?: string }) => void;
  onReset: () => void;
};

export function IncidentFilters({ severity, status, resource, hasFilters, onChange, onReset }: Props) {
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()} aria-label="Filtres des incidents">
      <div className="flex flex-col gap-1">
        <label htmlFor="f-severity" className="text-xs text-fg-2">Criticité</label>
        <select id="f-severity" className={selectCls} value={severity ?? ""} onChange={(e) => onChange({ severity: e.target.value || undefined })}>
          <option value="">Toutes</option>
          {Object.values(Severity).map((s) => <option key={s} value={s}>{severityLabel(s)}</option>)}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="f-status" className="text-xs text-fg-2">Statut</label>
        <select id="f-status" className={selectCls} value={status ?? ""} onChange={(e) => onChange({ status: e.target.value || undefined })}>
          <option value="">Tous</option>
          {Object.values(IncidentStatus).map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
        </select>
      </div>
      {resource && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-fg-2">Ressource</span>
          <Button onClick={() => onChange({ resource: undefined })} aria-label={`Retirer le filtre ressource ${resource}`}>
            <span className="max-w-[200px] truncate font-mono text-xs">{resource}</span><span aria-hidden="true">×</span>
          </Button>
        </div>
      )}
      {hasFilters && <Button onClick={onReset}>Réinitialiser les filtres</Button>}
    </form>
  );
}
