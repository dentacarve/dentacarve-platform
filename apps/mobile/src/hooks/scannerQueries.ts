/** Phase 4 (integrations-ai): React Query hooks for connected scanners and the scan pre-check. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ConnectScannerRequest, ImportToCaseRequest } from '@dd/shared';
import { api } from '../lib/api';
import { scanQualityRefetchInterval } from '../lib/scannerLogic';
import { useActiveOrgId } from '../providers/AuthProvider';

export const scannerKeys = {
  connectors: (orgId: string | null) => ['scanners', 'connectors', orgId] as const,
  connections: (orgId: string | null) => ['scanners', 'connections', orgId] as const,
  imports: (orgId: string | null) => ['scanners', 'imports', orgId] as const,
  scanQuality: (caseId: string) => ['scanQuality', caseId] as const,
};

export function useScannerConnectors() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: scannerKeys.connectors(orgId),
    queryFn: () => api().integrations.connectors(),
    staleTime: 5 * 60_000,
  });
}

export function useScannerConnections() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: scannerKeys.connections(orgId),
    queryFn: () => api().integrations.connections(),
  });
}

export function useScannerImports() {
  const orgId = useActiveOrgId();
  return useQuery({
    queryKey: scannerKeys.imports(orgId),
    queryFn: () => api().integrations.imports(),
    refetchInterval: 30_000,
  });
}

/** Refresh connections + inbox after any scanner action. */
function useInvalidateScanners() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['scanners'] });
  };
}

export function useConnectScanner() {
  const done = useInvalidateScanners();
  return useMutation({
    mutationFn: (body: ConnectScannerRequest) => api().integrations.connect(body),
    onSuccess: done,
  });
}

export function useDisconnectScanner() {
  const done = useInvalidateScanners();
  return useMutation({
    mutationFn: (id: string) => api().integrations.disconnect(id),
    onSuccess: done,
  });
}

export function useSyncScanner() {
  const done = useInvalidateScanners();
  return useMutation({ mutationFn: (id: string) => api().integrations.sync(id), onSuccess: done });
}

export function useSimulateMockScan() {
  const done = useInvalidateScanners();
  return useMutation({
    mutationFn: (id: string) => api().integrations.simulateMock(id),
    onSuccess: done,
  });
}

export function useRotateInboundAddress() {
  const done = useInvalidateScanners();
  return useMutation({
    mutationFn: (id: string) => api().integrations.rotateInboundAddress(id),
    onSuccess: done,
  });
}

export function useShareLinkImport() {
  const done = useInvalidateScanners();
  return useMutation({
    mutationFn: (url: string) => api().integrations.shareLink({ url }),
    onSuccess: done,
  });
}

export function useImportToCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ImportToCaseRequest }) =>
      api().integrations.importToCase(id, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['scanners'] });
      void qc.invalidateQueries({ queryKey: ['cases'] });
    },
  });
}

export function useIgnoreImport() {
  const done = useInvalidateScanners();
  return useMutation({
    mutationFn: (id: string) => api().integrations.ignore(id),
    onSuccess: done,
  });
}

/** Scan pre-check for a case; polls every 3 s while analysis is pending. */
export function useScanQuality(caseId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: scannerKeys.scanQuality(caseId ?? ''),
    queryFn: () => api().scanQuality.get(caseId!),
    enabled: !!caseId && enabled,
    refetchInterval: (q) => scanQualityRefetchInterval(q.state.data),
  });
}

export function useRerunScanQuality(caseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api().scanQuality.rerun(caseId),
    onSuccess: (data) => qc.setQueryData(scannerKeys.scanQuality(caseId), data),
  });
}
