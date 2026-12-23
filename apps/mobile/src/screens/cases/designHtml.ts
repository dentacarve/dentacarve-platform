import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { api, reachableUrl } from '../../lib/api';
import { htmlFileName } from './draftHistoryLogic';

/**
 * Review loop: the draft's HTML 3D file (exocad webview export, or one the
 * server generates from the protected preview). Signed link → cache → open
 * in-app (WebView) or the share sheet (Save to Files, AirDrop, mail → exocad).
 * Allowed while the draft awaits approval; the STLs stay locked until paid.
 */
function dir(): Directory {
  const d = new Directory(Paths.cache, 'design-html');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

export async function fetchDesignHtml(
  caseId: string,
  versionId: string,
  reference: string,
  draft: number,
): Promise<File> {
  const link = await api().cases.designHtml(caseId, versionId);
  const target = new File(dir(), htmlFileName(reference, draft, link.fileName));
  if (target.exists) target.delete();
  return File.downloadFileAsync(reachableUrl(link.url), target);
}

export async function shareDesignHtml(file: File, title: string): Promise<void> {
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, {
      dialogTitle: title,
      mimeType: 'text/html',
      UTI: 'public.html',
    });
}
