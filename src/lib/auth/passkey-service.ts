/**
 * Passkey (Face ID / Touch ID / Windows Hello) service boundary through Supabase Auth WebAuthn.
 *
 * Like auth-service and mfa-service, every failure becomes a plain message (raw error text is
 * never shown). The server never trusts browser state: the proxy and session helpers check the
 * verified JWT's `aal` / `amr` claims.
 */

import { createClient } from '@/lib/supabase-browser';

const GENERIC_ERROR = 'Something went wrong. Please try again.';

/**
 * A "not allowed" answer this fast (the challenge request included) never showed a prompt: the
 * browser cannot open Face ID / Touch ID at all, as in an in-app browser. That fails in well under
 * half a second, while closing a prompt that did open takes a person longer than this.
 */
const NO_PROMPT_MS = 700;
const NO_PROMPT_SIGNIN_ERROR =
  'Face ID / Touch ID could not open in this browser. Try Safari or Chrome, or sign in with your password.';
const NO_PROMPT_REGISTER_ERROR = 'Face ID / Touch ID did not open in this browser. Try Safari or Chrome.';

export type PasskeyItem = {
  id: string;
  friendlyName: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export type PasskeySignInResult =
  | { ok: true }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled?: false; expired?: boolean; disabled?: boolean; error: string };

export type PasskeyResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; cancelled?: boolean; disabled?: boolean; error: string };

const DEVICE_KEY = 'pumpdesk.passkey.onThisDevice';
const OFFER_DISMISSED_KEY = 'pumpdesk.passkey.offerDismissedAt';
const OFFER_SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

function readStorage(key: string): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or storage turned off: the reminder is only a convenience.
  }
}

/**
 * The browser never tells a site whether it holds a passkey for it, so this browser remembers it
 * once a passkey is added or used here. Only a hint for the screens, never a security check.
 */
export function rememberPasskeyOnThisDevice(): void {
  writeStorage(DEVICE_KEY, '1');
}

/** True when a passkey was added or used in this browser before. */
export function hasPasskeyOnThisDevice(): boolean {
  return readStorage(DEVICE_KEY) === '1';
}

/** "Not now" on the Face ID / Touch ID offer: ask again in this browser after 30 days. */
export function snoozePasskeyOffer(): void {
  writeStorage(OFFER_DISMISSED_KEY, String(Date.now()));
}

/** True when the browser can use passkeys, has none from this site yet, and the offer is not snoozed. */
export function shouldOfferPasskey(): boolean {
  if (!isPasskeySupported() || hasPasskeyOnThisDevice()) return false;
  const dismissedAt = Number(readStorage(OFFER_DISMISSED_KEY));
  return !dismissedAt || Date.now() - dismissedAt > OFFER_SNOOZE_MS;
}

/** True when Supabase Auth has passkeys turned on. When it can't say, they count as off: nothing is offered. */
export async function arePasskeysTurnedOn(): Promise<boolean> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
    });
    const settings = (await response.json()) as { passkeys_enabled?: unknown };
    return response.ok && settings.passkeys_enabled === true;
  } catch {
    return false;
  }
}

/** True when this browser exposes the WebAuthn API needed for Face ID / Touch ID passkeys. */
export function isPasskeySupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.get === 'function'
  );
}

/** True when the browser supports passkey autofill in the email field (Conditional UI). */
export async function isConditionalPasskeySupported(): Promise<boolean> {
  if (!isPasskeySupported()) return false;
  const pkc = window.PublicKeyCredential as typeof PublicKeyCredential & {
    isConditionalMediationAvailable?: () => Promise<boolean>;
  };
  if (typeof pkc.isConditionalMediationAvailable !== 'function') return false;
  try {
    return await pkc.isConditionalMediationAvailable();
  } catch {
    return false;
  }
}

/** What this device calls its passkey unlock, for button text: "Face ID" on iPhone and iPad, and so on. */
export function biometricName(userAgent?: string): string {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (/iPhone|iPad/i.test(ua)) return 'Face ID';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Touch ID';
  if (/Windows/i.test(ua)) return 'Windows Hello';
  if (/Android/i.test(ua)) return 'Fingerprint';
  return 'Face ID / Touch ID';
}

/** Builds a short device label from the user agent (e.g. "Mac · Safari", "iPhone"). */
export function defaultDeviceLabel(userAgent?: string): string {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (!ua) return 'This device';

  let device = 'This device';
  if (/iPhone/i.test(ua)) device = 'iPhone';
  else if (/iPad/i.test(ua)) device = 'iPad';
  else if (/Macintosh|Mac OS X/i.test(ua)) device = 'Mac';
  else if (/Android/i.test(ua)) device = 'Android';
  else if (/Windows/i.test(ua)) device = 'Windows';

  let browser = '';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua) || /FxiOS\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return browser ? `${device} (${browser})` : device;
}

function getErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

function getErrorStatus(error: unknown): number | undefined {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    return typeof status === 'number' ? status : undefined;
  }
  return undefined;
}

function isCancelledError(error: unknown): boolean {
  const code = getErrorCode(error);
  if (code === 'ERROR_CEREMONY_ABORTED') return true;
  if (error && typeof error === 'object' && 'name' in error) {
    const name = (error as { name?: unknown }).name;
    if (name === 'NotAllowedError' || name === 'AbortError') return true;
  }
  if (error && typeof error === 'object' && 'cause' in error) {
    const cause = (error as { cause?: unknown }).cause;
    if (cause && typeof cause === 'object' && 'name' in cause) {
      const name = (cause as { name?: unknown }).name;
      if (name === 'NotAllowedError' || name === 'AbortError') return true;
    }
  }
  return false;
}

function isPasskeyDisabledError(error: unknown): boolean {
  const code = getErrorCode(error);
  const status = getErrorStatus(error);
  return (
    code === 'webauthn_disabled' ||
    code === 'passkey_disabled' ||
    code === 'feature_disabled' ||
    status === 404 ||
    status === 501
  );
}

function mapPasskeyError(error: unknown, context: 'signin' | 'register' | 'manage'): string {
  const code = getErrorCode(error);
  const status = getErrorStatus(error);

  if (isPasskeyDisabledError(error)) {
    return 'Face ID / Touch ID sign-in is not available yet. Sign in with your password.';
  }
  // Supabase lets a session add or remove passkeys only after the 6-digit code step (aal2). A passkey
  // sign-in is aal1 there, so someone who came in with Face ID is sent back through the code once.
  if (code === 'insufficient_aal') {
    return 'To add or remove a device, sign out and sign in with your password and 6-digit code first.';
  }
  if (code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
    return 'This device is already set up with a passkey for your account.';
  }
  if (code === 'ERROR_INVALID_DOMAIN' || code === 'ERROR_INVALID_RP_ID') {
    return 'Passkeys cannot be used on this web address. Ask your admin to check the site domain.';
  }
  if (code === 'webauthn_challenge_expired') {
    return 'That prompt timed out. Please try again.';
  }
  if (code === 'over_request_rate_limit' || status === 429) {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (code === 'user_banned') {
    return 'This account has been suspended. Contact your admin.';
  }
  if (context === 'signin' && (code === 'invalid_credentials' || code === 'webauthn_credential_not_found')) {
    return 'No matching Face ID / Touch ID passkey was found for this site. Sign in with your password instead.';
  }
  return GENERIC_ERROR;
}

/** Signs in with a registered Face ID / Touch ID / Windows Hello passkey. */
export async function signInWithPasskey(options?: {
  conditional?: boolean;
  signal?: AbortSignal;
}): Promise<PasskeySignInResult> {
  if (!isPasskeySupported()) {
    return { ok: false, error: 'This browser does not support Face ID or Touch ID sign-in.' };
  }
  const supabase = createClient();
  const startedAt = Date.now();
  const { error } = await supabase.auth.signInWithPasskey({
    options: {
      ...(options?.conditional ? { mediation: 'conditional' } : {}),
      ...(options?.signal ? { signal: options.signal } : {}),
    },
  });
  if (error) {
    if (isCancelledError(error)) {
      // Autofill waits quietly in the background; only a tapped button needs to explain itself.
      if (!options?.conditional && Date.now() - startedAt < NO_PROMPT_MS) return { ok: false, error: NO_PROMPT_SIGNIN_ERROR };
      return { ok: false, cancelled: true };
    }
    return {
      ok: false,
      expired: getErrorCode(error) === 'webauthn_challenge_expired',
      disabled: isPasskeyDisabledError(error),
      error: mapPasskeyError(error, 'signin'),
    };
  }
  rememberPasskeyOnThisDevice();
  return { ok: true };
}

/** Lists all passkeys registered for the signed-in user. */
export async function listPasskeys(): Promise<PasskeyResult<PasskeyItem[]>> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.passkey.list();
  if (error) {
    return {
      ok: false,
      disabled: isPasskeyDisabledError(error),
      error: mapPasskeyError(error, 'manage'),
    };
  }
  const items: PasskeyItem[] = (data ?? []).map((item) => ({
    id: item.id,
    friendlyName: item.friendly_name?.trim() || 'Saved passkey',
    createdAt: item.created_at,
    lastUsedAt: item.last_used_at ?? null,
  }));
  return { ok: true, data: items };
}

/** Registers a new passkey on this device and labels it so the user recognizes it later. */
export async function registerPasskey(friendlyName?: string): Promise<PasskeyResult<PasskeyItem>> {
  if (!isPasskeySupported()) {
    return { ok: false, error: 'This browser does not support Face ID or Touch ID passkeys.' };
  }
  const supabase = createClient();
  const startedAt = Date.now();
  const { data, error } = await supabase.auth.registerPasskey();
  if (getErrorCode(error) === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
    rememberPasskeyOnThisDevice();
  }
  if (error || !data) {
    if (isCancelledError(error)) {
      if (Date.now() - startedAt < NO_PROMPT_MS) return { ok: false, error: NO_PROMPT_REGISTER_ERROR };
      return { ok: false, cancelled: true, error: 'Cancelled.' };
    }
    return {
      ok: false,
      disabled: isPasskeyDisabledError(error),
      error: mapPasskeyError(error, 'register'),
    };
  }

  rememberPasskeyOnThisDevice();
  const label = (friendlyName?.trim() || defaultDeviceLabel()).slice(0, 120);
  if (label && label !== data.friendly_name) {
    // Best-effort naming; if rename fails the passkey is still registered and usable.
    await supabase.auth.passkey.update({ passkeyId: data.id, friendlyName: label }).catch(() => undefined);
  }

  return {
    ok: true,
    data: {
      id: data.id,
      friendlyName: label || data.friendly_name || 'Saved passkey',
      createdAt: data.created_at,
      lastUsedAt: null,
    },
  };
}

/** Removes a registered passkey from the signed-in user's account. */
export async function deletePasskey(passkeyId: string): Promise<PasskeyResult> {
  const supabase = createClient();
  const { error } = await supabase.auth.passkey.delete({ passkeyId });
  if (error) return { ok: false, error: mapPasskeyError(error, 'manage') };
  return { ok: true, data: undefined };
}
