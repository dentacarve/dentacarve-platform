import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { api, reachableUrl } from '../../lib/api';
import { devSettings } from '../../lib/devSettings';
import { htmlFileName } from './draftHistoryLogic';
import { t } from '../../i18n/core';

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

const DEMO = (title: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="font-family:-apple-system;background:#062E26;color:#EAF5EE;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><h2>${title}</h2><p>${t('cases.html.demo')}</p></div></body></html>`;

export async function fetchDesignHtml(
  caseId: string,
  versionId: string,
  reference: string,
  draft: number,
): Promise<File> {
  if (devSettings.isMock()) {
    const f = new File(dir(), htmlFileName(reference, draft));
    if (f.exists) f.delete();
    f.create();
    f.write(DEMO(`${reference} · ${t('cases.draftN', { n: draft })}`));
    return f;
  }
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
