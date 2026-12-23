/** Order form: teeth validation, accepted scan files, stored file kind / content type. */
import type { FileKind } from '../enums';
import type { CaseTypeDto } from '../schemas';
import { areConsecutive } from '../teeth';

export function validateTeeth(
  ct: Pick<CaseTypeDto, 'minUnits' | 'maxUnits' | 'requiresConsecutiveTeeth'>,
  teeth: number[],
): string | null {
  if (ct.minUnits == null) return null;
  if (teeth.length < ct.minUnits)
    return ct.minUnits === 1 ? 'Select at least one tooth' : `Select at least ${ct.minUnits} teeth`;
  if (ct.maxUnits != null && teeth.length > ct.maxUnits)
    return `Select at most ${ct.maxUnits} teeth`;
  if (ct.requiresConsecutiveTeeth && teeth.length > 1 && !areConsecutive(teeth))
    return 'Bridge teeth must be next to each other on one arch';
  return null;
}

export const SCAN_EXTENSIONS = ['stl', 'ply', 'obj', 'zip', 'dcm'] as const;

export function fileExtension(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
}

export function isAcceptedScan(
  name: string,
  allowed: readonly string[] = SCAN_EXTENSIONS,
): boolean {
  return allowed.includes(fileExtension(name));
}

/** Guess the stored file kind from the slot + extension. */
export function kindForFile(name: string, slotKinds: readonly FileKind[] | undefined): FileKind {
  const ext = fileExtension(name);
  if (ext === 'dcm') return 'CBCT_DICOM';
  if (ext === 'zip' && (!slotKinds || slotKinds.includes('SCANNER_EXPORT_ZIP')))
    return 'SCANNER_EXPORT_ZIP';
  return slotKinds?.[0] ?? 'ATTACHMENT';
}

export function contentTypeFor(name: string): string {
  switch (fileExtension(name)) {
    case 'stl':
      return 'model/stl';
    case 'ply':
      return 'application/ply';
    case 'obj':
      return 'model/obj';
    case 'zip':
      return 'application/zip';
    case 'dcm':
      return 'application/dicom';
    default:
      return 'application/octet-stream';
  }
}

/** File kinds that are design outputs (locked until files are released). */
export const OUTPUT_KINDS: ReadonlySet<string> = new Set([
  'OUTPUT_RESTORATION',
  'OUTPUT_MODEL',
  'OUTPUT_SIDECAR',
  'OUTPUT_PROJECT',
  'OUTPUT_GUIDE_PDF',
  'CASE_SUMMARY_PDF',
]);
