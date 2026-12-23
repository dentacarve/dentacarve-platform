/**
 * Tooth numbering. FDI (ISO 3950) is the storage system; Universal and Palmer
 * are display conversions (FR-055).
 *   Permanent: quadrants 1-4, teeth 1-8   (11..18, 21..28, 31..38, 41..48)
 *   Primary:   quadrants 5-8, teeth 1-5   (51..55, 61..65, 71..75, 81..85)
 */
import { z } from 'zod';

export type Arch = 'UPPER' | 'LOWER';
export type NumberingSystem = 'FDI' | 'UNIVERSAL' | 'PALMER';

export function isValidFdi(n: number): boolean {
  if (!Number.isInteger(n)) return false;
  const q = Math.floor(n / 10);
  const t = n % 10;
  if (q >= 1 && q <= 4) return t >= 1 && t <= 8;
  if (q >= 5 && q <= 8) return t >= 1 && t <= 5;
  return false;
}

export const FdiToothSchema = z.number().int().refine(isValidFdi, 'Not a valid FDI tooth number');

export function quadrant(fdi: number): number {
  assertFdi(fdi);
  return Math.floor(fdi / 10);
}

export function isPrimary(fdi: number): boolean {
  return quadrant(fdi) >= 5;
}

export function arch(fdi: number): Arch {
  const q = quadrant(fdi);
  return q === 1 || q === 2 || q === 5 || q === 6 ? 'UPPER' : 'LOWER';
}

function assertFdi(fdi: number): void {
  if (!isValidFdi(fdi)) throw new RangeError(`Invalid FDI tooth: ${fdi}`);
}

/** Permanent teeth only: FDI -> Universal 1..32. Primary -> letters A..T. */
export function fdiToUniversal(fdi: number): string {
  assertFdi(fdi);
  const q = Math.floor(fdi / 10);
  const t = fdi % 10;
  switch (q) {
    case 1:
      return String(9 - t);
    case 2:
      return String(8 + t);
    case 3:
      return String(25 - t);
    case 4:
      return String(24 + t);
    case 5:
      return String.fromCharCode(65 + 5 - t); // 55->A .. 51->E
    case 6:
      return String.fromCharCode(65 + 4 + t); // 61->F .. 65->J
    case 7:
      return String.fromCharCode(65 + 15 - t); // 75->K .. 71->O
    case 8:
      return String.fromCharCode(65 + 14 + t); // 81->P .. 85->T
    default:
      throw new RangeError(`Invalid FDI tooth: ${fdi}`);
  }
}

export function universalToFdi(u: string): number {
  const s = u.trim().toUpperCase();
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    if (n >= 1 && n <= 8) return 10 + (9 - n);
    if (n >= 9 && n <= 16) return 20 + (n - 8);
    if (n >= 17 && n <= 24) return 30 + (25 - n);
    if (n >= 25 && n <= 32) return 40 + (n - 24);
  } else if (/^[A-T]$/.test(s)) {
    const i = s.charCodeAt(0) - 65; // 0..19
    if (i <= 4) return 50 + (5 - i);
    if (i <= 9) return 60 + (i - 4);
    if (i <= 14) return 70 + (15 - i);
    return 80 + (i - 14);
  }
  throw new RangeError(`Invalid Universal tooth: ${u}`);
}

/** Palmer notation as text: quadrant symbol + tooth, e.g. 36 -> "LL6" (lower-left 6). */
export function fdiToPalmer(fdi: number): string {
  assertFdi(fdi);
  const q = Math.floor(fdi / 10);
  const t = fdi % 10;
  const quad = ['UR', 'UL', 'LL', 'LR'][(q - 1) % 4];
  return `${quad}${q >= 5 ? String.fromCharCode(64 + t) : t}`;
}

export function formatTooth(fdi: number, system: NumberingSystem): string {
  switch (system) {
    case 'FDI':
      return String(fdi);
    case 'UNIVERSAL':
      return fdiToUniversal(fdi);
    case 'PALMER':
      return fdiToPalmer(fdi);
  }
}

/**
 * Position of a tooth along its arch from patient's right to left
 * (upper: 18..11,21..28 / lower: 48..41,31..38). Used for adjacency.
 */
export function archPosition(fdi: number): number {
  const q = quadrant(fdi);
  const t = fdi % 10;
  const max = isPrimary(fdi) ? 5 : 8;
  const rightSide = q === 1 || q === 4 || q === 5 || q === 8;
  return rightSide ? max - t : max - 1 + t;
}

/** True when the teeth form one unbroken run on the same arch (e.g. bridge 34-35-36). */
export function areConsecutive(teeth: number[]): boolean {
  if (teeth.length === 0) return false;
  teeth.forEach(assertFdi);
  const a = arch(teeth[0]!);
  const p = isPrimary(teeth[0]!);
  if (!teeth.every((t) => arch(t) === a && isPrimary(t) === p)) return false;
  const pos = [...new Set(teeth.map(archPosition))].sort((x, y) => x - y);
  if (pos.length !== teeth.length) return false;
  return pos.every((v, i) => i === 0 || v === pos[i - 1]! + 1);
}
