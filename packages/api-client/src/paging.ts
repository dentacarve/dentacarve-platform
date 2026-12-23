import type { Paginated } from '@dd/shared';

/**
 * Every row of a paged list, for screens that filter, sort or count in the browser.
 * One page alone would silently hide the rest. `max` bounds the work.
 */
export async function fetchAllPages<T>(
  page: (cursor?: string) => Promise<Paginated<T>>,
  max = 1000,
): Promise<Paginated<T>> {
  const first = await page();
  const items = [...first.items];
  let next = first.nextCursor;
  while (next && items.length < max) {
    const p = await page(next);
    if (p.items.length === 0) break;
    items.push(...p.items);
    next = p.nextCursor;
  }
  return { ...first, items, nextCursor: next };
}
