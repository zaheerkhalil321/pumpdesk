import 'server-only';

/** The most rows the database API gives in one answer (max_rows). The rest is cut off without an error. */
export const PAGE_ROWS = 1000;

/** Ids looked up together: they go in the address of the request, which has a length limit. */
export const ID_BATCH = 150;

interface Answer<T> {
  data: T[] | null;
  error: unknown;
}

/**
 * Every row of a query, however many there are. `page` builds the query for one range of rows; it must sort
 * by something that never ties (end with the id), or a row could be missed between two pages.
 */
export async function readAll<T>(page: (from: number, to: number) => PromiseLike<Answer<T>>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_ROWS - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_ROWS) return rows;
  }
}

/** The rows for a long list of ids, asked for a batch at a time, side by side. */
export async function readByIds<T>(ids: readonly string[], batch: (ids: string[]) => PromiseLike<Answer<T>>): Promise<T[]> {
  const unique = [...new Set(ids)];
  const answers = await Promise.all(inBatches(unique).map((part) => batch(part)));
  return answers.flatMap(({ data, error }) => {
    if (error) throw error;
    return data ?? [];
  });
}

/** Cuts a list into pieces of `size`. */
export function inBatches<T>(items: readonly T[], size = ID_BATCH): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}
