import { File } from 'expo-file-system';
import { api, reachableUrl } from './api';
import { devSettings } from './devSettings';
import type { ProofContentType } from './paymentState';
import { t } from '../i18n/core';

export interface PickedProof {
  uri: string;
  name: string;
  size: number;
  contentType: ProofContentType;
}

/**
 * Bank-transfer proof: POST /payments/:id/proof-upload (API) → PUT the bytes
 * to the presigned storage URL with the headers it returned (storage, not the
 * API — same split as scan uploads in upload.ts) → return the proofKey for
 * POST /payments/:id/bank-transfer.
 */
export async function uploadProof(paymentId: string, f: PickedProof): Promise<string> {
  const target = await api().payments.proofUpload(paymentId, {
    fileName: f.name.slice(0, 200),
    contentType: f.contentType,
    sizeBytes: Math.max(1, f.size),
  });
  if (devSettings.isMock()) return target.proofKey;
  const task = new File(f.uri).createUploadTask(reachableUrl(target.uploadUrl), {
    httpMethod: 'PUT',
    headers: target.headers,
  } as Parameters<File['createUploadTask']>[1]);
  const res = await task.uploadAsync();
  if (!res || res.status < 200 || res.status >= 300)
    throw new Error(t('payments.bank.proofUploadFailed', { status: res?.status ?? 'network' }));
  return target.proofKey;
}
