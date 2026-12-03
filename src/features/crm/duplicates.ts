/** A company name as people mean it: no case, no extra spaces. */
function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** A customer that already uses this name, if there is one. Same names are allowed; this is only a heads-up. */
export function findSameNameCustomer<T extends { id: string; name: string }>(
  name: string,
  customers: readonly T[],
  ignoreId?: string,
): T | null {
  const key = nameKey(name);
  if (!key) return null;
  return customers.find((c) => c.id !== ignoreId && nameKey(c.name) === key) ?? null;
}

const INACTIVE_BADGE = 'bg-amber-50 text-amber-800 border border-amber-300';

/**
 * Picker options for customers. A name used by more than one customer gets its main contact (or first site)
 * after it, e.g. "Accurate Concrete · Alex Morgan", so two customers with the same name can be told apart.
 */
export function customerChoices<
  T extends {
    id: string;
    name: string;
    inactive?: boolean;
    contacts?: readonly { name: string }[];
    sites?: readonly { address: string }[];
  },
>(customers: readonly T[]): { value: string; label: string; badge?: string; badgeClassName?: string }[] {
  const counts = new Map<string, number>();
  for (const c of customers) counts.set(nameKey(c.name), (counts.get(nameKey(c.name)) ?? 0) + 1);
  return customers.map((c) => {
    // An inactive customer (kept only for an existing order) gets an amber badge, so it stands out.
    const flag = c.inactive ? { badge: 'Inactive', badgeClassName: INACTIVE_BADGE } : {};
    if ((counts.get(nameKey(c.name)) ?? 0) < 2) return { value: c.id, label: c.name, ...flag };
    const hint = c.contacts?.[0]?.name || c.sites?.[0]?.address || '';
    return { value: c.id, label: hint ? `${c.name.trim()} · ${hint}` : c.name, ...flag };
  });
}
