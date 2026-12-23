/** Minutes after midnight → 'HH:MM' ('' = not set). */
export const hm = (m: number | null | undefined) =>
  m == null
    ? ''
    : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** 'H:MM', 'HHMM' or '' → minutes, null when empty, undefined when it is not a time. */
export function parseTime(text: string, max: number): number | null | undefined {
  const s = text.trim();
  if (!s) return null;
  const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(s);
  if (!m || Number(m[2]) > 59) return undefined;
  const total = Number(m[1]) * 60 + Number(m[2]);
  return total <= max ? total : undefined;
}
