/**
 * Upload content sniffing (security review 2026-12): the extension allow-list
 * alone trusts the client, so on completion we check the stored bytes match
 * the claimed type (magic numbers), refuse executables/scripts in any slot,
 * and apply the worker's ZIP guards (workers/python/dd_workers/limits.py,
 * safezip.py) to the central directory before anything unpacks it.
 */
import { readZipDirectory } from '../../common/zip';

/** Same defaults as the worker (WORKER_MAX_ZIP_*) — keep in sync. */
export const ZIP_LIMITS = {
  maxEntries: 5000,
  maxUncompressed: 1024 * 1024 * 1024,
  maxRatio: 200,
} as const;

export type SniffResult = { ok: true } | { ok: false; reason: string };

const startsWith = (b: Buffer, sig: number[], at = 0) =>
  b.length >= at + sig.length && sig.every((x, i) => b[at + i] === x);

const isZip = (b: Buffer) =>
  startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06]);

/** Executables / scripts are refused whatever the extension says (HTML only where explicitly allowed). */
function dangerous(b: Buffer, allowHtml = false): string | null {
  if (startsWith(b, [0x4d, 0x5a])) return 'Windows executable';
  if (startsWith(b, [0x7f, 0x45, 0x4c, 0x46])) return 'ELF executable';
  if (startsWith(b, [0xcf, 0xfa, 0xed, 0xfe]) || startsWith(b, [0xfe, 0xed, 0xfa, 0xcf]))
    return 'Mach-O executable';
  if (startsWith(b, [0x23, 0x21])) return 'script';
  const t = b.subarray(0, 256).toString('latin1').trimStart().toLowerCase();
  if (
    !allowHtml &&
    (t.startsWith('<!doctype html') || t.startsWith('<html') || t.startsWith('<script'))
  )
    return 'HTML document';
  if (t.startsWith('<svg') || (t.startsWith('<?xml') && t.includes('<svg'))) return 'SVG image';
  return null;
}

function looksText(b: Buffer): boolean {
  const n = Math.min(b.length, 4096);
  for (let i = 0; i < n; i++) {
    const c = b[i]!;
    if (c === 0) return false;
  }
  return true;
}

/**
 * @param head first bytes of the object (>= 512 when the file is that big)
 * @param size stored size in bytes
 */
export function sniffContent(
  ext: string,
  head: Buffer,
  size: number,
  /** Review loop: DESIGN_HTML uploads (designer's HTML 3D viewer) — always served as a download. */
  opts: { allowHtml?: boolean } = {},
): SniffResult {
  const bad = dangerous(head, opts.allowHtml);
  if (bad) return { ok: false, reason: `File content is a ${bad}, not .${ext}` };
  const mismatch = (what: string): SniffResult => ({
    ok: false,
    reason: `File content does not look like ${what} (.${ext})`,
  });
  switch (ext) {
    case 'stl': {
      const ascii = head.subarray(0, 5).toString('latin1').toLowerCase() === 'solid';
      if (ascii) return { ok: true };
      if (size < 84) return mismatch('an STL mesh');
      // Binary STL: 80-byte header + uint32 triangle count + 50 bytes per triangle.
      const tris = head.length >= 84 ? head.readUInt32LE(80) : -1;
      return tris >= 0 && 84 + tris * 50 === size ? { ok: true } : mismatch('an STL mesh');
    }
    case 'ply':
      return head.subarray(0, 3).toString('latin1') === 'ply'
        ? { ok: true }
        : mismatch('a PLY mesh');
    case 'obj':
      return looksText(head) ? { ok: true } : mismatch('an OBJ mesh');
    case 'zip':
    case '3mf':
      return isZip(head) ? { ok: true } : mismatch('a ZIP archive');
    case 'dcm':
    case 'dicom':
      // Part-10 files: 128-byte preamble + "DICM"; raw datasets (no preamble) start with group 0x0002/0x0008.
      if (head.subarray(128, 132).toString('latin1') === 'DICM') return { ok: true };
      return startsWith(head, [0x02, 0x00]) || startsWith(head, [0x08, 0x00])
        ? { ok: true }
        : mismatch('a DICOM file');
    case 'jpg':
    case 'jpeg':
      return startsWith(head, [0xff, 0xd8, 0xff]) ? { ok: true } : mismatch('a JPEG image');
    case 'png':
      return startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        ? { ok: true }
        : mismatch('a PNG image');
    case 'html':
    case 'htm': {
      if (!opts.allowHtml) return mismatch('an allowed file');
      const t = head.subarray(0, 4096).toString('utf8').trimStart().toLowerCase();
      return looksText(head) &&
        (t.startsWith('<!doctype html') || t.startsWith('<html') || t.startsWith('<'))
        ? { ok: true }
        : mismatch('an HTML document');
    }
    case 'pdf':
      return head.subarray(0, 5).toString('latin1') === '%PDF-' ? { ok: true } : mismatch('a PDF');
    // Voice notes (VOICE_NOTE): recorder / MediaRecorder containers.
    case 'm4a':
    case 'mp4':
      return head.subarray(4, 8).toString('latin1') === 'ftyp'
        ? { ok: true }
        : mismatch('an M4A audio file');
    case 'aac':
      return (head[0] === 0xff && (head[1]! & 0xf6) === 0xf0) ||
        head.subarray(4, 8).toString('latin1') === 'ftyp'
        ? { ok: true }
        : mismatch('an AAC audio file');
    case 'webm':
      return startsWith(head, [0x1a, 0x45, 0xdf, 0xa3])
        ? { ok: true }
        : mismatch('a WebM audio file');
    case 'ogg':
      return head.subarray(0, 4).toString('latin1') === 'OggS'
        ? { ok: true }
        : mismatch('an Ogg audio file');
    case 'mp3':
      return head.subarray(0, 3).toString('latin1') === 'ID3' ||
        (head[0] === 0xff && (head[1]! & 0xe0) === 0xe0)
        ? { ok: true }
        : mismatch('an MP3 audio file');
    case 'wav':
      return head.subarray(0, 4).toString('latin1') === 'RIFF' &&
        head.subarray(8, 12).toString('latin1') === 'WAVE'
        ? { ok: true }
        : mismatch('a WAV audio file');
    default:
      return { ok: true };
  }
}

/** ZIP-bomb / traversal guard on the central directory (parity with safezip.iter_zip). */
export function checkZipDirectory(tail: Buffer, size: number): SniffResult {
  const entries = readZipDirectory(tail, size);
  if (!entries) return { ok: true }; // zip64 / huge comment: the worker's full guard still applies
  if (entries.length > ZIP_LIMITS.maxEntries)
    return { ok: false, reason: `Archive has too many entries (${entries.length})` };
  let total = 0;
  for (const e of entries) {
    const n = e.name.replace(/\\/g, '/');
    if (n.startsWith('/') || /^[A-Za-z]:/.test(n) || n.split('/').includes('..'))
      return { ok: false, reason: 'Archive contains an unsafe path' };
    if (e.encrypted) return { ok: false, reason: 'Encrypted archives are not supported' };
    total += e.uncompressedSize;
    if (total > ZIP_LIMITS.maxUncompressed)
      return { ok: false, reason: 'Archive expands beyond the size limit' };
    if (e.compressedSize > 0 && e.uncompressedSize / e.compressedSize > ZIP_LIMITS.maxRatio)
      return {
        ok: false,
        reason: 'Archive has a suspicious compression ratio (possible zip bomb)',
      };
    if (e.compressedSize === 0 && e.uncompressedSize > 0)
      return { ok: false, reason: 'Archive has invalid entry sizes' };
  }
  return { ok: true };
}
