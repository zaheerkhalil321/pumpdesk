'use server';

import { revalidatePath } from 'next/cache';

import { authedAction } from '@/server/action';
import { FieldConflictError, NotFoundError } from '@/server/errors';
import {
  createPourTypeSchema,
  POUR_TYPE_EDITORS,
  setPourTypeFavoriteSchema,
  updatePourTypeSchema,
} from '@/features/pour-types/schemas';

const SORT_STEP = 10;
const NAME_TAKEN = { name: ['A pour type with this name already exists.'] };

function revalidatePourTypes() {
  revalidatePath('/settings');
  revalidatePath('/schedule');
  revalidatePath('/orders');
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505';
}

export const createPourType = authedAction({
  schema: createPourTypeSchema,
  roles: POUR_TYPE_EDITORS,
  run: async ({ input, supabase }) => {
    // A new pour type goes to the end of the list.
    const { data: last, error: lastError } = await supabase
      .from('pour_types')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastError) throw lastError;

    const { data, error } = await supabase
      .from('pour_types')
      .insert({ name: input.name, is_active: input.isActive, sort_order: (last?.sort_order ?? 0) + SORT_STEP })
      .select('id')
      .single();
    if (error) throw isUniqueViolation(error) ? new FieldConflictError(NAME_TAKEN) : error;
    revalidatePourTypes();
    return { id: data.id };
  },
});

/** Pour types are never deleted: turn one off and it is greyed out on new orders but stays on old ones. */
export const updatePourType = authedAction({
  schema: updatePourTypeSchema,
  roles: POUR_TYPE_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('pour_types')
      .update({ name: input.name, is_active: input.isActive })
      .eq('id', input.id)
      .select('id');
    if (error) throw isUniqueViolation(error) ? new FieldConflictError(NAME_TAKEN) : error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidatePourTypes();
    return { id: input.id };
  },
});

export const setPourTypeFavorite = authedAction({
  schema: setPourTypeFavoriteSchema,
  roles: POUR_TYPE_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('pour_types')
      .update({ is_favorite: input.isFavorite })
      .eq('id', input.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidatePourTypes();
    return { id: input.id };
  },
});
