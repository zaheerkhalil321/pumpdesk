'use server';

import { revalidatePath } from 'next/cache';

import { authedAction } from '@/server/action';
import { deleteListItemSchema, LIST_ITEM_DELETERS } from '@/features/lists/schemas';

const IN_USE = 'P0001';

/**
 * Deletes a supplier, pour type, inventory item or tag that no order uses. The database checks the role and the
 * orders again and logs the delete. If an order started using it meanwhile, nothing is deleted and inUse is true.
 */
export const deleteListItem = authedAction({
  schema: deleteListItemSchema,
  roles: LIST_ITEM_DELETERS,
  run: async ({ input, supabase }) => {
    const { error } = await supabase.rpc('delete_list_item', { p_kind: input.kind, p_id: input.id });
    if (error && error.code === IN_USE) return { deleted: false, inUse: true };
    if (error) throw error;
    revalidatePath('/settings');
    revalidatePath('/schedule');
    revalidatePath('/orders');
    return { deleted: true, inUse: false };
  },
});
