import 'server-only';

import { ROLE_LABELS } from '@/features/branches/server/queries';
import type { MyAccount } from '@/features/account/types';
import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';

/** The signed-in person's name, sign-in email and role, for Settings > Your account. */
export async function getMyAccount(): Promise<MyAccount> {
  const session = await requireSession();
  const supabase = await createClient();
  const [me, claims] = await Promise.all([
    supabase.from('app_users').select('full_name').eq('id', session.userId).maybeSingle(),
    supabase.auth.getClaims(),
  ]);
  if (me.error) throw me.error;
  const email = typeof claims.data?.claims?.email === 'string' ? claims.data.claims.email : '';
  return { fullName: me.data?.full_name?.trim() ?? '', email, roleLabel: ROLE_LABELS[session.role] };
}
