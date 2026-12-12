import type { SelectOption } from '@/components/ui/app-select';
import { inactiveSelectOption } from '@/features/lists/options';
import type { OrderFormInventoryItem } from '@/features/inventory/types';

/** The select value of a row whose item is not in the list (typed as free text, or gone): kept so editing never loses it. */
export const keptItemValue = (row: { itemId?: string | null; name: string }) => `kept:${row.itemId ?? row.name}`;

/**
 * The item dropdown on one "Equipment & supplies" row: active items, then inactive ones at the end, faded and
 * not clickable. A row whose item is not in the list at all keeps it as the first option.
 */
export function inventoryItemOptions(
  inventory: readonly OrderFormInventoryItem[],
  row: { itemId?: string | null; name: string },
): SelectOption[] {
  const options: SelectOption[] = [
    ...inventory.filter((item) => item.isActive).map((item) => ({ value: item.id, label: item.name })),
    ...inventory.filter((item) => !item.isActive).map((item) => inactiveSelectOption(item.id, item.name)),
  ];
  const known = row.itemId ? inventory.some((item) => item.id === row.itemId) : false;
  if (row.name.trim() && !known) options.unshift({ value: keptItemValue(row), label: row.name });
  return options;
}
