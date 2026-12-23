import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { adminApi } from '../session';

/** Fetch a file from a signed-in API path (CSV, PDF) and open the share sheet. */
export async function shareApiFile(
  path: string,
  fileName: string,
  mimeType: string,
  query?: Record<string, string | number | boolean | undefined | null>,
): Promise<void> {
  const data = await adminApi().http.request<ArrayBuffer>('GET', path, {
    query,
    responseType: 'arrayBuffer',
  });
  await shareBytes(new Uint8Array(data), fileName, mimeType);
}

/** Business data: exported files are removed on the next export and at admin sign-out. */
export function clearAdminFiles() {
  try {
    const dir = new Directory(Paths.cache, 'admin');
    if (dir.exists) dir.delete();
  } catch {
    /* nothing to remove */
  }
}

export async function shareBytes(bytes: Uint8Array | string, fileName: string, mimeType: string) {
  clearAdminFiles();
  const dir = new Directory(Paths.cache, 'admin');
  dir.create({ intermediates: true });
  const file = new File(dir, fileName.replace(/[^\w.-]+/g, '-'));
  file.create();
  file.write(bytes);
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
}
