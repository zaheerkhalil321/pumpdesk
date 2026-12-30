import { redirect } from 'next/navigation';

import { MFA_DEFAULT_RETURN } from '@/lib/auth/guard';

/** The bare address opens the board. Someone signed out never gets here: the proxy sends them to sign in. */
export default function Home() {
  redirect(MFA_DEFAULT_RETURN);
}
