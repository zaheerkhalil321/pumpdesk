import 'server-only';

import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import { toTagColor } from '@/features/tags/colors';
import { TAG_TARGETS, type Tag, type TagTarget } from '@/features/tags/types';

const isTarget = (value: string): value is TagTarget => (TAG_TARGETS as readonly string[]).includes(value);

/** The company's tags in their saved order, inactive ones included. Read through the user client, so RLS applies. */
export async function listTags(): Promise<Tag[]> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('tags')
    .select('id, name, color, applies_to, is_active')
    .order('sort_order')
    .order('name');
  if (error) throw error;
  return (data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    color: toTagColor(t.color),
    appliesTo: (t.applies_to ?? []).filter(isTarget),
    isActive: t.is_active,
  }));
}
