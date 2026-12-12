import 'server-only';

import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import type { InventoryItem, QuantityKind } from '@/features/inventory/types';

const toKind = (value: string): QuantityKind => (value === 'count' ? 'count' : 'length');

/** The company's inventory list in its saved order, inactive items included. Read through the user client, so RLS applies. */
export async function listInventoryItems(): Promise<InventoryItem[]> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('inventory_items')
    .select('id, name, quantity_kind, is_active')
    .order('sort_order')
    .order('name');
  if (error) throw error;
  return (data ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    quantityKind: toKind(item.quantity_kind),
    isActive: item.is_active,
  }));
}
