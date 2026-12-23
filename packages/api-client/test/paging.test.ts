import { describe, expect, it } from 'vitest';
import { fetchAllPages } from '../src/paging';

const source = (total: number, size: number) => (cursor?: string) => {
  const from = Number(cursor ?? 0);
  const items = Array.from({ length: Math.min(size, total - from) }, (_, i) => from + i);
  const next = from + size < total ? String(from + size) : null;
  return Promise.resolve({ items, nextCursor: next, total });
};

describe('fetchAllPages', () => {
  it('returns rows beyond the first page', async () => {
    const r = await fetchAllPages(source(230, 100));
    expect(r.items).toHaveLength(230);
    expect(new Set(r.items).size).toBe(230);
    expect(r.nextCursor).toBeNull();
  });
  it('stops at the maximum', async () => {
    expect((await fetchAllPages(source(5000, 100), 300)).items).toHaveLength(300);
  });
});
