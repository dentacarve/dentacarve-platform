import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import { api } from './api';

/**
 * Invoice / receipt / monthly statement PDFs: @dd/api-client returns the bytes (ArrayBuffer) →
 * write to the cache → preview in-app on iOS (WKWebView renders PDFs) or hand
 * to the share sheet on Android (its WebView can't render PDFs; the sheet
 * offers Drive / a PDF viewer / mail).
 */
/** `statement`: the id is the month (YYYY-MM). */
export type PdfKind = 'invoice' | 'receipt' | 'statement';

function pdfDir(): Directory {
  const dir = new Directory(Paths.cache, 'pdf');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

export function safePdfName(name: string): string {
  const base =
    name
      .replace(/\.pdf$/i, '')
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'document';
  return `${base.slice(0, 80)}.pdf`;
}

export async function fetchPdfToCache(kind: PdfKind, id: string, fileName: string): Promise<File> {
  const bytes =
    kind === 'invoice'
      ? await api().billing.invoicePdf(id)
      : kind === 'statement'
        ? await api().statements.monthlyPdf(id)
        : await api().billing.receiptPdf(id);
  const file = new File(pdfDir(), safePdfName(fileName));
  if (file.exists) file.delete();
  file.create();
  file.write(new Uint8Array(bytes));
  return file;
}

export async function sharePdf(uri: string, title: string): Promise<void> {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      dialogTitle: title,
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
    });
  }
}

export async function openPdf(
  nav: Pick<NavigationProp<ParamListBase>, 'navigate'>,
  o: { kind: PdfKind; id: string; title: string; fileName: string },
): Promise<void> {
  const file = await fetchPdfToCache(o.kind, o.id, o.fileName);
  if (Platform.OS === 'ios') nav.navigate('PdfViewer', { uri: file.uri, title: o.title });
  else await sharePdf(file.uri, o.title);
}
