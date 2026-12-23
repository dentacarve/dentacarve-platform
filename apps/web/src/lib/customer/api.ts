'use client';
/**
 * Customer portal data layer. Every call goes through the one browser
 * @dd/api-client (BFF → bearer), with the same query keys and invalidation the
 * mobile app uses (apps/mobile/src/hooks/queries.ts).
 */
import { fetchAllPages } from '@dd/api-client';
import type { CaseListQuery } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { api, browserUrl } from '@/lib/api/client';

export const qk = {
  me: ['me'] as const,
  orgs: ['orgs'] as const,
  cases: (q?: object) => ['cases', q ?? {}] as const,
  case: (id: string) => ['case', id] as const,
  designVersion: (caseId: string, versionId?: string) =>
    ['designVersion', caseId, versionId] as const,
  caseTypes: ['catalog', 'case-types-full'] as const,
  tiers: (ct?: string) => ['tiers', ct ?? ''] as const,
  subscription: ['subscription'] as const,
  credits: ['credits'] as const,
  plans: ['plans'] as const,
  invoices: ['invoices'] as const,
  notifications: ['notifications'] as const,
  payment: (id: string) => ['payment', id] as const,
};

export function useCases(query: Partial<CaseListQuery> = {}) {
  return useQuery({
    queryKey: qk.cases(query),
    queryFn: () => fetchAllPages((cursor) => api.cases.list({ limit: 100, ...query, cursor })),
    refetchInterval: 60_000,
  });
}
export function useCase(id: string | null | undefined, opts: { poll?: number } = {}) {
  return useQuery({
    queryKey: qk.case(id ?? ''),
    queryFn: () => api.cases.get(id!),
    enabled: !!id,
    refetchInterval: opts.poll,
  });
}
export function useCaseTypes() {
  return useQuery({
    queryKey: qk.caseTypes,
    queryFn: () => api.catalog.caseTypes(),
    staleTime: 5 * 60_000,
  });
}
export function useTiers(caseTypeCode?: string) {
  return useQuery({
    queryKey: qk.tiers(caseTypeCode),
    queryFn: () => api.catalog.tiers(undefined, caseTypeCode),
    staleTime: 60_000,
  });
}
export function useSubscription() {
  return useQuery({ queryKey: qk.subscription, queryFn: () => api.billing.subscription() });
}
export function useCredits() {
  return useQuery({ queryKey: qk.credits, queryFn: () => api.billing.credits({ limit: 50 }) });
}
export function usePlans() {
  return useQuery({
    queryKey: qk.plans,
    queryFn: () => api.billing.plans(),
    staleTime: 5 * 60_000,
  });
}
export function useInvoices() {
  return useQuery({
    queryKey: qk.invoices,
    queryFn: () => fetchAllPages((cursor) => api.billing.invoices({ limit: 100, cursor })),
  });
}
export function useOrgs() {
  return useQuery({ queryKey: qk.orgs, queryFn: () => api.orgs.list(), staleTime: 5 * 60_000 });
}
export function useMe() {
  return useQuery({ queryKey: qk.me, queryFn: () => api.me.get() });
}
export function useNotifications() {
  return useQuery({
    queryKey: qk.notifications,
    queryFn: () => api.notifications.list({ limit: 100 }),
    refetchInterval: 60_000,
  });
}

/** After a case changes: the case, the lists, the inbox. */
export function useInvalidateCase() {
  const qc = useQueryClient();
  return useCallback(
    (id?: string) => {
      if (id) void qc.invalidateQueries({ queryKey: qk.case(id) });
      void qc.invalidateQueries({ queryKey: ['cases'] });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
    [qc],
  );
}
export function useInvalidateBilling() {
  const qc = useQueryClient();
  return useCallback(() => {
    for (const k of [qk.subscription, qk.credits, qk.plans, qk.invoices])
      void qc.invalidateQueries({ queryKey: k });
  }, [qc]);
}

// ── Account deletion ─────────────────────────────────────────────────────

/** Data rights (DPDP / GDPR): deletion request status, exports, consents. */
export function useDeletionStatus() {
  return useQuery({ queryKey: ['me', 'deletion'], queryFn: () => api.me.deletionStatus() });
}
/** Polls every 3 s while an export is being prepared. */
export function useLatestExport() {
  return useQuery({
    queryKey: ['me', 'export'],
    queryFn: () => api.me.latestExport(),
    refetchInterval: (q) => (q.state.data?.export?.status === 'QUEUED' ? 3_000 : false),
  });
}
export function useConsents() {
  return useQuery({
    queryKey: ['me', 'consents'],
    queryFn: () => api.me.getConsents(),
    staleTime: 5 * 60_000,
  });
}

// ── Files ────────────────────────────────────────────────────────────────

/** Save bytes (invoice / receipt PDFs) as a download. */
export function saveBytes(bytes: ArrayBuffer, fileName: string, type = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Trigger a browser download from a (signed) URL. */
export function downloadUrl(url: string, fileName?: string) {
  const a = document.createElement('a');
  a.href = browserUrl(url);
  if (fileName) a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Bank-transfer proof: presigned PUT (same split as scan uploads). */
export async function uploadProof(
  paymentId: string,
  file: File,
  contentType: 'image/jpeg' | 'image/png' | 'application/pdf',
): Promise<string> {
  const target = await api.payments.proofUpload(paymentId, {
    fileName: file.name.slice(0, 200),
    contentType,
    sizeBytes: Math.max(1, file.size),
  });
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', browserUrl(target.uploadUrl));
    for (const [k, v] of Object.entries(target.headers))
      if (k.toLowerCase() !== 'content-length' && k.toLowerCase() !== 'host')
        xhr.setRequestHeader(k, v);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Proof upload failed (${xhr.status})`));
    xhr.onerror = () => reject(new Error('Network error while uploading the proof'));
    xhr.send(file);
  });
  return target.proofKey;
}
