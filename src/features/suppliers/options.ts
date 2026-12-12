import type { OrderFormSupplier } from '@/features/suppliers/types';

/** Finds a supplier by name, case ignored, active or not. */
export function findSupplier(suppliers: readonly OrderFormSupplier[], name: string): OrderFormSupplier | undefined {
  const needle = name.trim().toLowerCase();
  return needle ? suppliers.find((s) => s.name.toLowerCase() === needle) : undefined;
}

/**
 * What the supplier search list shows for the typed text: active suppliers first, then inactive ones at the end
 * (shown faded and not clickable). An exact name or empty text shows the whole list.
 */
export function supplierMatches(suppliers: readonly OrderFormSupplier[], typed: string): OrderFormSupplier[] {
  const needle = typed.trim().toLowerCase();
  const hits =
    !needle || findSupplier(suppliers, needle)
      ? suppliers
      : suppliers.filter((s) => s.name.toLowerCase().includes(needle));
  return [...hits.filter((s) => s.isActive), ...hits.filter((s) => !s.isActive)];
}
