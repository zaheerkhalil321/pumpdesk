import 'server-only';

import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import type { PourType } from '@/features/pour-types/types';

/** The company's pour types in their saved order, inactive ones included. Read through the user client, so RLS applies. */
export async function listPourTypes(): Promise<PourType[]> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('pour_types')
    .select('id, name, is_active, is_favorite')
    .order('sort_order')
    .order('name');
  if (error) throw error;
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    isActive: p.is_active,
    isFavorite: p.is_favorite,
  }));
}
