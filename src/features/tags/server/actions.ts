'use server';

import { revalidatePath } from 'next/cache';

import { authedAction } from '@/server/action';
import { FieldConflictError, NotFoundError } from '@/server/errors';
import { createTagSchema, TAG_EDITORS, updateTagSchema } from '@/features/tags/schemas';

const SORT_STEP = 10;
const NAME_TAKEN = { name: ['A tag with this name already exists.'] };

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505';
}

export const createTag = authedAction({
  schema: createTagSchema,
  roles: TAG_EDITORS,
  run: async ({ input, supabase }) => {
    // A new tag goes to the end of the list.
    const { data: last, error: lastError } = await supabase
      .from('tags')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastError) throw lastError;

    const { data, error } = await supabase
      .from('tags')
      .insert({
        name: input.name,
        color: input.color,
        applies_to: input.appliesTo,
        is_active: input.isActive,
        sort_order: (last?.sort_order ?? 0) + SORT_STEP,
      })
      .select('id')
      .single();
    if (error) throw isUniqueViolation(error) ? new FieldConflictError(NAME_TAKEN) : error;
    revalidatePath('/settings');
    return { id: data.id };
  },
});

/** Tags are never deleted: turn one off and it is retired, but stays wherever it was used. */
export const updateTag = authedAction({
  schema: updateTagSchema,
  roles: TAG_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('tags')
      .update({ name: input.name, color: input.color, applies_to: input.appliesTo, is_active: input.isActive })
      .eq('id', input.id)
      .select('id');
    if (error) throw isUniqueViolation(error) ? new FieldConflictError(NAME_TAKEN) : error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidatePath('/settings');
    return { id: input.id };
  },
});
