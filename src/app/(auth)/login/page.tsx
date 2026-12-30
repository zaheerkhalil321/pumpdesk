import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { LoginForm } from '@/components/auth/login-form';
import { MFA_DEFAULT_RETURN } from '@/lib/auth/guard';
import { getSession } from '@/server/session';

export const metadata: Metadata = {
  title: 'Sign in · PumpDesk',
};

/** Fields that must never stay in the address bar (an old sign-in that went out as GET put them there). */
const SECRET_PARAMS = ['password', 'email', 'rememberMe'] as const;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  if (SECRET_PARAMS.some((key) => key in params)) {
    const kept = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if ((SECRET_PARAMS as readonly string[]).includes(key) || value === undefined) continue;
      for (const v of Array.isArray(value) ? value : [value]) kept.append(key, v);
    }
    const query = kept.toString();
    redirect(query ? `/login?${query}` : '/login');
  }
  // Already signed in, in another tab for example. The same check as the board's, so the two never send
  // someone without an active account back and forth.
  if (await getSession()) redirect(MFA_DEFAULT_RETURN);
  return <LoginForm />;
}
