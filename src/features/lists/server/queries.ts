import 'server-only';

import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import type { ListKind, ListUseCounts } from '@/features/lists/types';

/** How many orders (not deleted) use each item of one list. */
export async function listItemUseCounts(kind: ListKind): Promise<ListUseCounts> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('list_item_use_counts', { p_kind: kind });
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((row) => [row.id, row.uses]));
}
