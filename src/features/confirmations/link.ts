/**
 * Where customer confirmation links point. Set PUBLIC_APP_URL to the company's own domain (carriers
 * reject texts with shared or shortened link domains). On Vercel the production domain is used when it
 * is not set. Null means no link can be made, so the text is not sent.
 */
export function confirmationBaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const explicit = env.PUBLIC_APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel.replace(/\/+$/, '')}`;
  return null;
}

/** The short public path the customer opens: /c/<token>. */
export function confirmationUrl(base: string, token: string): string {
  return `${base}/c/${token}`;
}

/** A token as the database makes it: 32 random bytes, URL-safe base64 (43 characters). */
export const CONFIRMATION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,64}$/;
