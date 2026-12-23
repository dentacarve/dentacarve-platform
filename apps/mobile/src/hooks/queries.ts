import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchAllPages } from '@dd/api-client';
import type { CaseDetail } from '@dd/shared';
import { api } from '../lib/api';
import { useActiveOrgId } from '../providers/AuthProvider';

/** Kept as an alias so screens read one name; designerNotes is CaseNoteDto[] in @dd/shared now. */
export type CaseDetailX = CaseDetail;

export const qk = {
  cases: (orgId: string | null) => ['cases', orgId] as const,
  case: (id: string) => ['case', id] as const,
  caseTypes: (orgId: string | null) => ['caseTypes', orgId] as const,
  tiers: (orgId: string | null, ct?: string) => ['tiers', orgId, ct] as const,
  notifications: ['notifications'] as const,
  unread: ['unread'] as const,
  orgs: ['orgs'] as const,
  subscription: ['subscription'] as const,
  plans: ['plans'] as const,
  credits: ['credits'] as const,
  invoices: ['invoices'] as const,
};

export function useCases() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: qk.cases(orgId),
    queryFn: () =>
      fetchAllPages((cursor) =>
        api().cases.list({ ...(orgId ? { organizationId: orgId } : {}), limit: 100, cursor }),
      ),
    refetchInterval: 15_000,
  });
}

const LIVE = new Set([
  'SUBMITTED',
  'VALIDATING',
  'INTAKE_REVIEW',
  'IN_DESIGN',
  'ASSIGNED',
  'READY_FOR_ASSIGNMENT',
  'IN_QC',
  'PREVIEW_PROCESSING',
  'REVISION_REQUESTED',
  'PAID',
  'PAYMENT_VERIFICATION',
]);

export function useCase(id: string) {
  return useQuery({
    queryKey: qk.case(id),
    queryFn: () => api().cases.get(id) as Promise<CaseDetailX>,
    enabled: !!id,
    refetchInterval: (q) => (q.state.data && LIVE.has(q.state.data.status) ? 5_000 : false),
  });
}

export function useCaseTypes() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: qk.caseTypes(orgId),
    queryFn: () => api().catalog.caseTypes(orgId ?? undefined),
    staleTime: 10 * 60_000,
  });
}

export function useTiers(caseTypeCode?: string) {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: qk.tiers(orgId, caseTypeCode),
    queryFn: () => api().catalog.tiers(orgId ?? undefined, caseTypeCode),
    enabled: !!caseTypeCode,
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: qk.notifications,
    queryFn: () => api().notifications.list({ limit: 50 }),
    refetchInterval: 20_000,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: qk.unread,
    queryFn: () => api().notifications.unreadCount(),
    refetchInterval: 20_000,
  });
}

export function useOrgs() {
  return useQuery({ queryKey: qk.orgs, queryFn: () => api().orgs.list() });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { ids?: string[]; all?: boolean }) => api().notifications.markRead(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.notifications });
      void qc.invalidateQueries({ queryKey: qk.unread });
    },
  });
}

export function useInvalidateCase() {
  const qc = useQueryClient();
  return (id: string) => {
    void qc.invalidateQueries({ queryKey: qk.case(id) });
    void qc.invalidateQueries({ queryKey: ['cases'] });
    void qc.invalidateQueries({ queryKey: qk.notifications });
    void qc.invalidateQueries({ queryKey: qk.unread });
  };
}

// ── Billing (Phase 2) ────────────────────────────────────────────────

export function useSubscription() {
  return useQuery({ queryKey: qk.subscription, queryFn: () => api().billing.subscription() });
}

export function usePlans() {
  return useQuery({
    queryKey: qk.plans,
    queryFn: () => api().billing.plans(),
    staleTime: 10 * 60_000,
  });
}

export function useCredits() {
  return useQuery({ queryKey: qk.credits, queryFn: () => api().billing.credits({ limit: 50 }) });
}

export function useInvoices() {
  return useQuery({
    queryKey: qk.invoices,
    queryFn: () => fetchAllPages((cursor) => api().billing.invoices({ limit: 100, cursor })),
  });
}

export function useInvalidateBilling() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: qk.subscription });
    void qc.invalidateQueries({ queryKey: qk.credits });
    void qc.invalidateQueries({ queryKey: qk.invoices });
  };
}
