/**
 * Pure helpers for WhatsApp intake (Phase 4): read a case type, turnaround
 * tier and FDI teeth out of a dentist's free text, map a WhatsApp media item
 * to a file extension, and pick the case-type input slot it fills. No PHI is
 * logged; unknown text simply leaves the defaults (the dentist completes the
 * draft in the app).
 */
import { type InputSlot, isValidFdi } from '@dd/shared';

export interface CaseTypeRef {
  code: string;
  name: string;
}

export interface CaseHints {
  caseTypeCode?: string;
  tierCode?: string;
  teeth: number[];
}

/** Common words dentists use -> seeded case type codes (checked before names). */
const SYNONYMS: [RegExp, string][] = [
  [/\bimplant\s+crowns?\b/, 'IMPLANT_CROWN'],
  [/\b(custom\s+)?abutments?\b/, 'CUSTOM_ABUTMENT'],
  [/\bsurgical\s+guides?\b|\bimplant\s+guides?\b/, 'SURGICAL_GUIDE'],
  [/\bnight\s*guards?\b|\bocclusal\s+splints?\b|\bsplints?\b/, 'NIGHT_GUARD'],
  [/\bdentures?\b/, 'DENTURE_ARCH'],
  [/\baligners?\b/, 'ALIGNER_CASE'],
  [/\bsmile\s+design\b/, 'SMILE_DESIGN'],
  [/\bveneers?\b/, 'VENEER'],
  [/\binlays?\b|\bonlays?\b/, 'INLAY_ONLAY'],
  [/\bbridges?\b/, 'BRIDGE_UNIT'],
  [/\bcrowns?\b|\bcaps?\b/, 'CROWN'],
];

const TIERS: [RegExp, string][] = [
  [/\b(rush|urgent|asap|same\s*day)\b/, 'RUSH'],
  [/\b(express|fast|quick)\b/, 'EXPRESS'],
  [/\bstandard\b/, 'STANDARD'],
];

export function parseCaseHints(
  text: string | null | undefined,
  caseTypes: CaseTypeRef[],
): CaseHints {
  const t = (text ?? '').toLowerCase();
  const out: CaseHints = { teeth: [] };
  if (!t.trim()) return out;
  const known = new Set(caseTypes.map((c) => c.code));
  for (const [re, code] of SYNONYMS)
    if (re.test(t) && known.has(code)) {
      out.caseTypeCode = code;
      break;
    }
  if (!out.caseTypeCode) {
    // Longest catalogue name first ("implant crown" before "crown").
    const byName = [...caseTypes].sort((a, b) => b.name.length - a.name.length);
    const hit = byName.find((c) => c.name && t.includes(c.name.toLowerCase()));
    if (hit) out.caseTypeCode = hit.code;
  }
  for (const [re, code] of TIERS)
    if (re.test(t)) {
      out.tierCode = code;
      break;
    }
  // FDI two-digit tooth numbers (11-18, 21-28, 31-38, 41-48), e.g. "crown 36", "#46", "teeth 11,21".
  const seen = new Set<number>();
  // Ranges within one quadrant: "14-16" -> 14, 15, 16.
  for (const m of t.matchAll(/(?:^|[^\d])([1-4][1-8])\s*[-–]\s*([1-4][1-8])(?![\d])/g)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (Math.floor(a / 10) !== Math.floor(b / 10)) continue;
    for (let n = Math.min(a, b); n <= Math.max(a, b); n++) seen.add(n);
  }
  for (const m of t.matchAll(/(?:^|[^\d])([1-4][1-8])(?![\d])/g)) {
    const n = Number(m[1]);
    if (isValidFdi(n)) seen.add(n);
  }
  out.teeth = [...seen].filter(isValidFdi).sort((x, y) => x - y);
  return out;
}

const MIME_EXT: Record<string, string> = {
  'model/stl': 'stl',
  'application/sla': 'stl',
  'application/vnd.ms-pki.stl': 'stl',
  'model/x.stl-binary': 'stl',
  'model/obj': 'obj',
  'application/x-tgif': 'obj',
  'application/ply': 'ply',
  'model/ply': 'ply',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/dicom': 'dcm',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

/** Extension from the document's file name, else from the MIME type. */
export function extensionFor(
  fileName: string | undefined,
  mimeType: string | undefined,
): string | null {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec((fileName ?? '').trim());
  if (m) return m[1]!.toLowerCase();
  const mime = (mimeType ?? '').split(';')[0]!.trim().toLowerCase();
  return MIME_EXT[mime] ?? null;
}

/** First slot accepting the extension that still has room (required slots first). */
export function pickSlot(
  slots: InputSlot[],
  ext: string,
  filled: Record<string, number>,
): InputSlot | null {
  const ordered = [...slots].sort((a, b) => Number(b.required) - Number(a.required));
  return (
    ordered.find(
      (s) =>
        (s.extensions.length === 0 || s.extensions.includes(ext)) &&
        (filled[s.code] ?? 0) < s.maxFiles,
    ) ?? null
  );
}
