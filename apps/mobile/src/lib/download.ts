import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { api, reachableUrl } from './api';

/**
 * Final files: POST /v1/files/:id/download-link (short-lived presigned URL) →
 * download into the cache → system share sheet (Files, AirDrop, mail, the lab's
 * CAM machine…).
 */
function cacheDir(): Directory {
  const dir = new Directory(Paths.cache, 'downloads');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

export async function downloadToCache(fileId: string, fileName: string): Promise<File> {
  const dir = cacheDir();
  const target = new File(dir, fileName);
  if (target.exists) target.delete();
  const link = await api().files.downloadLink(fileId);
  return File.downloadFileAsync(reachableUrl(link.url), target);
}

/** Fetch a short-lived signed URL (e.g. a protected preview) into the cache. */
export async function downloadUrlToCache(url: string, fileName: string): Promise<File> {
  const target = new File(cacheDir(), fileName);
  if (target.exists) target.delete();
  return File.downloadFileAsync(reachableUrl(url), target);
}

export async function downloadAndShare(fileId: string, fileName: string): Promise<void> {
  const file = await downloadToCache(fileId, fileName);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { dialogTitle: fileName, UTI: 'public.data' });
  }
}
