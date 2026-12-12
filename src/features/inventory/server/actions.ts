'use server';

import { revalidatePath } from 'next/cache';

import { authedAction } from '@/server/action';
import { NotFoundError } from '@/server/errors';
import {
  createInventoryItemSchema,
  INVENTORY_EDITORS,
  updateInventoryItemSchema,
} from '@/features/inventory/schemas';

const SORT_STEP = 10;

function revalidateInventory() {
  revalidatePath('/settings');
  revalidatePath('/schedule');
  revalidatePath('/orders');
}

export const createInventoryItem = authedAction({
  schema: createInventoryItemSchema,
  roles: INVENTORY_EDITORS,
  run: async ({ input, supabase }) => {
    // A new item goes to the end of the list.
    const { data: last, error: lastError } = await supabase
      .from('inventory_items')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastError) throw lastError;

    const { data, error } = await supabase
      .from('inventory_items')
      .insert({
        name: input.name,
        quantity_kind: input.quantityKind,
        sort_order: (last?.sort_order ?? 0) + SORT_STEP,
      })
      .select('id')
      .single();
    if (error) throw error;
    revalidateInventory();
    return { id: data.id };
  },
});

/** Items are never deleted: turn one off with isActive false and it leaves the order form but stays on old orders. */
export const updateInventoryItem = authedAction({
  schema: updateInventoryItemSchema,
  roles: INVENTORY_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('inventory_items')
      .update({ name: input.name, quantity_kind: input.quantityKind, is_active: input.isActive })
      .eq('id', input.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidateInventory();
    return { id: input.id };
  },
});
