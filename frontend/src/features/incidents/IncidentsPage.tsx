import { ErrorState } from "../../components/ui/ErrorState";
import { Button } from "../../components/ui/Button";
import { ChevronLeft, ChevronRight } from "../../components/ui/icons";
import { IncidentFilters } from "./IncidentFilters";
import { IncidentTable } from "./IncidentTable";
import { PAGE_SIZE, type SortKey, useIncidentQuery } from "./useIncidentQuery";

export default function IncidentsPage() {
  const { severity, status, resource, sort, order, page, query, update, hasFilters } = useIncidentQuery();
  const data = query.data?.data;
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const reset = () => update({ severity: undefined, status: undefined, resource: undefined });
  const onSort = (key: SortKey) =>
    update({ sort: key, order: sort === key && order === "desc" ? "asc" : "desc" });

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Incidents</h1>
          <p className="mt-1 text-sm text-fg-2" aria-live="polite">
            {query.isPending ? "Chargement…" : `${total} incident${total > 1 ? "s" : ""}${hasFilters ? " correspondent aux filtres" : ""}`}
          </p>
        </div>
        <IncidentFilters
          severity={severity}
          status={status}
          resource={resource}
          hasFilters={hasFilters}
          onChange={(patch) => update(patch)}
          onReset={reset}
        />
      </div>

      {query.isError ? (
        <ErrorState error={query.error} what="les incidents" onRetry={() => query.refetch()} />
      ) : !query.isPending && data?.items.length === 0 ? (
        <div className="rounded-lg border border-line bg-panel p-8 text-center">
          <p className="font-medium">Aucun incident ne correspond à ces filtres.</p>
          <Button className="mt-4" onClick={reset}>Réinitialiser les filtres</Button>
        </div>
      ) : (
        <IncidentTable items={data?.items} loading={query.isPending} sort={sort} order={order} onSort={onSort} />
      )}

      {total > 0 && (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-3 text-sm text-fg-2">
          <span>
            {(page - 1) * PAGE_SIZE + 1} à {Math.min(page * PAGE_SIZE, total)} sur {total}
          </span>
          <div className="flex items-center gap-2">
            <Button aria-label="Page précédente" disabled={page <= 1} onClick={() => update({ page: String(page - 1) }, false)}><ChevronLeft /></Button>
            <span className="min-w-24 text-center">Page {page} sur {pages}</span>
            <Button aria-label="Page suivante" disabled={page >= pages} onClick={() => update({ page: String(page + 1) }, false)}><ChevronRight /></Button>
          </div>
        </nav>
      )}
    </div>
  );
}
