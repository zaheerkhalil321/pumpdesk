/**
 * Two-step sign-in rules, kept free of Next and Supabase so they can be unit tested.
 *
 * Every web dashboard user must finish two-step sign-in (an authenticator app code).
 * A session is only "full" at aal2. An aal1 session (password only) can reach the
 * code screen and nothing else.
 */

/** The code screen. It sets up the app the first time and asks for a code after that. */
export const MFA_PATH = '/mfa';

/**
 * Pages that work without any session: sign-in, password reset, the email link, and the customer's
 * pour confirmation page (/c/<secret>), whose secret link is checked by the database instead.
 */
const PUBLIC_AUTH_PATHS = ['/login', '/forgot-password', '/reset-password', '/auth', '/c'];

function matches(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function isPublicAuthPath(pathname: string): boolean {
  return PUBLIC_AUTH_PATHS.some((p) => matches(pathname, p));
}

/** The claims the guard reads from the verified access token. */
export type GuardClaims = { sub?: unknown; aal?: unknown; amr?: unknown } | null | undefined;

const PASSKEY_AMR_METHODS = new Set(['passkey', 'webauthn', 'mfa/webauthn']);

/** True when the verified token proves the user signed in with a hardware-bound Passkey (Face ID / Touch ID). */
export function hasPasskeyAmr(amr: unknown): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some((entry) => {
    if (typeof entry === 'string') return PASSKEY_AMR_METHODS.has(entry);
    if (entry && typeof entry === 'object' && 'method' in entry) {
      const method = (entry as { method?: unknown }).method;
      return typeof method === 'string' && PASSKEY_AMR_METHODS.has(method);
    }
    return false;
  });
}

export function isSignedIn(claims: GuardClaims): boolean {
  return typeof claims?.sub === 'string' && claims.sub.length > 0;
}

/**
 * True when the session passed two-step verification (aal2) or used a Passkey (Face ID / Touch ID).
 * The database asks the same in private.passed_two_step() (migration 0058): change both together.
 */
export function hasFullSession(claims: GuardClaims): boolean {
  if (!isSignedIn(claims)) return false;
  return claims?.aal === 'aal2' || hasPasskeyAmr(claims?.amr);
}

export type GuardDecision = 'allow' | 'login' | 'mfa';

/** What the proxy does with a request: let it through, or send it to sign-in or the code screen. */
export function guardRoute(pathname: string, claims: GuardClaims): GuardDecision {
  if (isPublicAuthPath(pathname)) return 'allow';
  if (!isSignedIn(claims)) return 'login';
  if (matches(pathname, MFA_PATH)) return 'allow';
  return hasFullSession(claims) ? 'allow' : 'mfa';
}

/** Where the code screen goes after a right code. Only known pages, never a link from the address bar. */
const MFA_RETURN_PATHS = ['/reset-password'];
export const MFA_DEFAULT_RETURN = '/schedule';

export function mfaReturnPath(next: unknown): string {
  return typeof next === 'string' && MFA_RETURN_PATHS.includes(next) ? next : MFA_DEFAULT_RETURN;
}

export type MfaStep = 'done' | 'verify' | 'enroll';

/**
 * What the code screen shows: a user with a verified app gets the code prompt, everyone else sets one up.
 * Changing the password asks for the code itself: Supabase refuses it in a session that came in with a passkey.
 */
export function mfaStep(claims: GuardClaims, hasVerifiedFactor: boolean, isForPassword = false): MfaStep {
  const isDone = isForPassword && hasVerifiedFactor ? claims?.aal === 'aal2' : hasFullSession(claims);
  if (isDone) return 'done';
  return hasVerifiedFactor ? 'verify' : 'enroll';
}
