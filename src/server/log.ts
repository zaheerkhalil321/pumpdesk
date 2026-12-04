import 'server-only';

type Level = 'info' | 'warn' | 'error';
type Fields = Record<string, string | number | boolean | null | undefined>;

/**
 * One JSON line per event, so the host's logs (Vercel) can be searched by area and event.
 * Never pass secrets, tokens, passwords, message bodies or full phone numbers: use maskPhone.
 */
export function log(level: Level, area: string, event: string, fields: Fields = {}): void {
  const line = JSON.stringify({ level, area, event, at: new Date().toISOString(), ...fields });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}

/** "+1207•••0168": enough to tell numbers apart in a log, not enough to text someone. */
export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  return phone.length <= 7 ? '•••' : `${phone.slice(0, 5)}•••${phone.slice(-4)}`;
}

/** The useful parts of any thrown value, without its stack. */
export function errorFields(error: unknown): Fields {
  if (error instanceof Error) return { error: error.message.slice(0, 300), errorName: error.name };
  if (error && typeof error === 'object') {
    const e = error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
    return {
      error: typeof e.message === 'string' ? e.message.slice(0, 300) : 'unknown error',
      pgCode: typeof e.code === 'string' ? e.code : undefined,
      details: typeof e.details === 'string' ? e.details.slice(0, 300) : undefined,
      hint: typeof e.hint === 'string' ? e.hint.slice(0, 200) : undefined,
    };
  }
  return { error: String(error).slice(0, 300) };
}
