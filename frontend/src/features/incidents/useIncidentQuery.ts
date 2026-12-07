import { keepPreviousData } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { useListIncidents } from "../../api/generated/incidents/incidents";
import { IncidentStatus, Severity, type ListIncidentsParams } from "../../api/generated/model";

export const PAGE_SIZE = 10;
export type SortKey = "severity" | "anomaly_score" | "created_at";

const oneOf = <T extends string>(values: Record<string, T>, v: string | null): T | undefined =>
  v && (Object.values(values) as string[]).includes(v) ? (v as T) : undefined;

// L'état (filtres, tri, page) vit dans l'URL : retour arrière depuis le détail = même vue.
export function useIncidentQuery() {
  const [sp, setSp] = useSearchParams();
  const severity = oneOf(Severity, sp.get("severity"));
  const status = oneOf(IncidentStatus, sp.get("status"));
  const sort: SortKey = oneOf({ a: "severity", b: "anomaly_score", c: "created_at" } as const, sp.get("sort")) ?? "created_at";
  const resource = sp.get("resource") || undefined;
  const order: "asc" | "desc" = sp.get("order") === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(sp.get("page")) || 1);

  const params: ListIncidentsParams = { severity, status, resource, sort, order, page, page_size: PAGE_SIZE };
  const query = useListIncidents(params, { query: { placeholderData: keepPreviousData } });

  const update = (patch: Record<string, string | undefined>, resetPage = true) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) (v ? next.set(k, v) : next.delete(k));
    if (resetPage) next.delete("page");
    setSp(next);
  };

  return { severity, status, resource, sort, order, page, query, update, hasFilters: Boolean(severity || status || resource) };
}
