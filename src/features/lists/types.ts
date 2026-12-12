/** The Settings lists that can delete an item that no order uses yet (migration 0042). */
export const LIST_KINDS = ['supplier', 'pour_type', 'inventory', 'tag'] as const;
export type ListKind = (typeof LIST_KINDS)[number];

/** How many orders use each item of a list, by item id. An id that is missing means 0. */
export type ListUseCounts = Record<string, number>;

/** "1 order", "12 orders". */
export function ordersLabel(count: number): string {
  return `${count} order${count === 1 ? '' : 's'}`;
}
