'use server';

import { revalidatePath } from 'next/cache';

import { ACCOUNT_EDITORS, updateMyNameSchema } from '@/features/account/schemas';
import { authedAction } from '@/server/action';
import { NotFoundError } from '@/server/errors';

/** Change the signed-in person's own name. RLS only lets a user update their own row. */
export const updateMyName = authedAction({
  schema: updateMyNameSchema,
  roles: ACCOUNT_EDITORS,
  run: async ({ input, session, supabase }) => {
    const { data, error } = await supabase
      .from('app_users')
      .update({ full_name: input.fullName })
      .eq('id', session.userId)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    // The name also shows in the side menu on every page.
    revalidatePath('/', 'layout');
    return { fullName: input.fullName };
  },
});
