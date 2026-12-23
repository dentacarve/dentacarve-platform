/**
 * Designer upload bundle: an exocad ZIP (or loose files) split into labelled
 * parts — crown / die / model base / exocad HTML / constructionInfo — each
 * uploaded as its own case file, plus the original ZIP as the project file.
 * Pure (no React) so it is unit-tested.
 */
import {
  checkDesignTeeth,
  type DesignPart,
  designPartOf,
  type FileKind,
  fileKindForPart,
  teethFromConstructionInfo,
  teethFromFileName,
  type ToothCheck,
} from '@dd/shared';
import { unzipSync } from 'fflate';

export interface BundleItem {
  /** Stable key in the list. */
  key: string;
  /** Name inside the ZIP / on disk (shown to the designer only). */
  name: string;
  part: DesignPart;
  kind: FileKind | null;
  teeth: number[];
  file: File;
}

const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)/;
const baseName = (n: string) => n.split('/').pop() ?? n;

/**
 * The server only takes 1–8 letter extensions, so the exocad
 * `.constructionInfo` (XML) travels as `<name>.constructionInfo.xml`.
 */
export function uploadName(name: string, part: DesignPart): string {
  const b = baseName(name);
  return part === 'construction' && !/\.xml$/i.test(b) ? `${b}.xml` : b;
}

export function itemFor(file: File, name = file.name): BundleItem {
  const part = designPartOf(name);
  return {
    key: `${name}:${file.size}`,
    name: baseName(name),
    part,
    kind: fileKindForPart(part),
    teeth: part === 'crown' || part === 'die' ? teethFromFileName(name) : [],
    file,
  };
}

/** Expand a ZIP into its parts; the ZIP itself is kept as the project file. */
export function expandZip(zip: File, bytes: Uint8Array): BundleItem[] {
  const entries = unzipSync(bytes, { filter: (f) => !f.name.endsWith('/') && !JUNK.test(f.name) });
  const items: BundleItem[] = [itemFor(zip)];
  for (const [name, data] of Object.entries(entries)) {
    const part = designPartOf(name);
    if (part === 'project' || part === 'other') continue;
    const type = part === 'html' ? 'text/html' : part === 'construction' ? 'application/xml' : '';
    // Copy into a fresh ArrayBuffer-backed view so File accepts it in every TS lib.
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    items.push(itemFor(new File([copy.buffer], baseName(name), { type }), name));
  }
  return items;
}

/** Teeth the design claims: crowns' file names + every constructionInfo. */
export function designTeeth(items: BundleItem[], constructionXml: string[] = []): number[] {
  const out = new Set<number>();
  for (const i of items) if (i.part === 'crown') i.teeth.forEach((t) => out.add(t));
  for (const x of constructionXml) teethFromConstructionInfo(x).forEach((t) => out.add(t));
  return [...out].sort((a, b) => a - b);
}

export function bundleToothCheck(
  caseTeeth: readonly number[],
  items: BundleItem[],
  constructionXml: string[] = [],
): ToothCheck & { found: number[] } {
  const found = designTeeth(items, constructionXml);
  return { ...checkDesignTeeth(caseTeeth, found), found };
}

export interface BundleReadiness {
  ready: boolean;
  missing: string[];
}

/** A draft needs at least one crown (restoration); the exocad HTML is strongly recommended. */
export function bundleReadiness(items: { part: DesignPart; uploaded: boolean }[]): BundleReadiness {
  const done = items.filter((i) => i.uploaded);
  const missing: string[] = [];
  if (!done.some((i) => i.part === 'crown')) missing.push('a crown / restoration file');
  return { ready: missing.length === 0, missing };
}

/** Only one HTML viewer per draft (the newest wins). */
export function dedupeHtml<T extends { part: DesignPart }>(items: T[]): T[] {
  const lastHtml = items.map((i) => i.part).lastIndexOf('html');
  return items.filter((i, idx) => i.part !== 'html' || idx === lastHtml);
}
