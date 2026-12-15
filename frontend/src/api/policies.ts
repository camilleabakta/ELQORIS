import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AlertSource, RiskLevel, Severity } from "./generated/model";
import { apiFetch } from "./mutator";

export interface ResponsePolicy {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
  priority: number;
  match_source: AlertSource | null;
  match_event_type: string | null;
  min_severity: Severity;
  action_type: string;
  shuffle_workflow_id: string;
  risk_level: RiskLevel;
  requires_approval: boolean;
  verification_check: string;
  created_at: string;
  updated_at: string;
}

export interface PolicyCreateInput {
  name: string;
  description: string;
  is_active: boolean;
  priority: number;
  match_source: AlertSource | null;
  match_event_type: string | null;
  min_severity: Severity;
  action_type: string;
  shuffle_workflow_id: string;
  risk_level: RiskLevel;
  requires_approval: boolean;
  verification_check: string;
}

export type PolicyUpdateInput = Partial<PolicyCreateInput>;

export const getListPoliciesQueryKey = () => ["/policies"] as const;

export const listPolicies = async (options?: RequestInit) =>
  apiFetch<{ data: ResponsePolicy[]; status: 200; headers: Headers }>("/policies", {
    ...options,
    method: "GET",
  });

export const createPolicy = async (payload: PolicyCreateInput, options?: RequestInit) =>
  apiFetch<{ data: ResponsePolicy; status: 201; headers: Headers }>("/policies", {
    ...options,
    method: "POST",
    body: JSON.stringify(payload),
  });

export const updatePolicy = async (policyId: string, payload: PolicyUpdateInput, options?: RequestInit) =>
  apiFetch<{ data: ResponsePolicy; status: 200; headers: Headers }>(`/policies/${policyId}`, {
    ...options,
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const deletePolicy = async (policyId: string, options?: RequestInit) =>
  apiFetch<{ data: undefined; status: 204; headers: Headers }>(`/policies/${policyId}`, {
    ...options,
    method: "DELETE",
  });

export function useListPolicies() {
  return useQuery({
    queryKey: getListPoliciesQueryKey(),
    queryFn: ({ signal }) => listPolicies({ signal }),
  });
}

export function useCreatePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: PolicyCreateInput) => createPolicy(data),
    onSuccess: () => qc.invalidateQueries({ queryKey: getListPoliciesQueryKey() }),
  });
}

export function useUpdatePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ policyId, data }: { policyId: string; data: PolicyUpdateInput }) => updatePolicy(policyId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: getListPoliciesQueryKey() }),
  });
}

export function useDeletePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (policyId: string) => deletePolicy(policyId),
    onSuccess: () => qc.invalidateQueries({ queryKey: getListPoliciesQueryKey() }),
  });
}
