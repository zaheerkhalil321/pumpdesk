/** How an item's quantity is counted on an order. */
export type ExtraItemUnit = 'ft' | 'm' | 'count';

export const EXTRA_ITEM_UNITS: readonly ExtraItemUnit[] = ['ft', 'm', 'count'];

/**
 * One line of "Equipment & supplies" on an order (stored in jobs.extra_items). The name and unit are
 * copied from the inventory item when the line is saved, so renaming or switching off an item later
 * never changes an old order. itemId is null for free text and for orders saved before the inventory list.
 */
export interface ExtraItem {
  itemId: string | null;
  name: string;
  quantity: number;
  unit: ExtraItemUnit;
}

/** The most a length can be, in feet or meters. Counts go to 100. */
export const MAX_LENGTH_QUANTITY = 2000;
export const MAX_COUNT_QUANTITY = 100;

const trimNumber = (value: number) => String(Math.round(value * 100) / 100);

/** "150 ft", "45 m" or "3". */
export function formatExtraQuantity(item: Pick<ExtraItem, 'quantity' | 'unit'>): string {
  return item.unit === 'count' ? trimNumber(item.quantity) : `${trimNumber(item.quantity)} ${item.unit}`;
}

/** `4" Hose — 150 ft`, `Hose Saucers — 3`. */
export function formatExtraItem(item: ExtraItem): string {
  return `${item.name} — ${formatExtraQuantity(item)}`;
}

/** One row of the order form's Equipment & supplies card, as typed: the quantity is still text. */
export interface ExtraItemRow {
  itemId: string | null;
  name: string;
  quantity: string;
  unit: ExtraItemUnit;
}

export const EMPTY_EXTRA_ROW: ExtraItemRow = { itemId: null, name: '', quantity: '1', unit: 'count' };

/** The rows to show for an order: its saved items, or one empty row. */
export function rowsFromItems(items: readonly ExtraItem[]): ExtraItemRow[] {
  return items.length > 0
    ? items.map((item) => ({ itemId: item.itemId, name: item.name, quantity: String(item.quantity), unit: item.unit }))
    : [EMPTY_EXTRA_ROW];
}

/** The lines to save: rows with no item are dropped, and an empty or zero quantity becomes 1. */
export function rowsToItems(rows: readonly ExtraItemRow[]): ExtraItem[] {
  return rows
    .filter((row) => row.name.trim())
    .map((row) => ({
      itemId: row.itemId,
      name: row.name.trim(),
      quantity: Number(row.quantity) || 1,
      unit: row.unit,
    }));
}

/** The unit a row takes when an item of this kind is picked: lengths keep ft or m, counts are pieces. */
export function unitForKind(kind: 'length' | 'count', current: ExtraItemUnit): ExtraItemUnit {
  if (kind === 'count') return 'count';
  return current === 'count' ? 'ft' : current;
}
