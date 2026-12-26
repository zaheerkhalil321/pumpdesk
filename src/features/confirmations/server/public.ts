import 'server-only';

import { errorFields, log } from '@/server/log';

import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { formatInTimeZone } from 'date-fns-tz';

import { createAdminClient } from '@/server/supabase-admin';
import { formatVolume, toVolumeUnit } from '@/features/company/volume';
import { formatE164 } from '@/lib/phone';
import { DEFAULT_TIMEZONE } from '@/lib/us-timezones';
import { CONFIRMATION_TOKEN_PATTERN } from '@/features/confirmations/link';
import type { ConfirmationDetails, ConfirmationPageState } from '@/features/confirmations/types';

/** Tries allowed per caller address (or per link) in 10 minutes. Far above what a real customer needs. */
export const VIEW_LIMIT = 60;
export const ANSWER_LIMIT = 20;
export const ANSWER_PER_LINK_LIMIT = 10;
const WINDOW_MINUTES = 10;

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

/** One-way hash, so neither addresses nor tokens are stored as they are. */
export function hashKey(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** The caller's address as the host (Vercel) reports it; the first entry is the one the visitor can't fake. */
export async function callerAddress(): Promise<{ ip: string; userAgent: string }> {
  const h = await headers();
  const forwarded = h.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || h.get('x-real-ip')?.trim() || 'unknown';
  return { ip, userAgent: h.get('user-agent') ?? '' };
}

/** Counts one try. False when this key is over its limit. */
export async function underLimit(admin: Admin, key: string, max: number): Promise<boolean> {
  const { data, error } = await admin.rpc('confirmation_rate_ok', {
    p_key: key,
    p_max: max,
    p_minutes: WINDOW_MINUTES,
  });
  if (error) throw error;
  return data === true;
}

export function logoUrlFor(path: unknown): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (typeof path !== 'string' || !path || !base) return null;
  return `${base}/storage/v1/object/public/company-logos/${path}`;
}

/** A map coordinate within ±limit, or null. */
function coordinate(value: unknown, limit: number): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/** Turns the database answer into what the page shows, in the order's time zone. */
export function toDetails(row: Record<string, unknown>): ConfirmationDetails {
  const tz = text(row.timezone) ?? DEFAULT_TIMEZONE;
  const start = String(row.scheduled_start);
  const arrive = text(row.arrive_by);
  const yards = Number(row.estimated_yards ?? 0);
  return {
    companyName: String(row.company_name ?? ''),
    companyPhone: text(row.company_phone) ? formatE164(String(row.company_phone)) : null,
    logoUrl: logoUrlFor(row.logo_path),
    termsUrl: text(row.terms_url),
    firstName: text(row.first_name),
    jobNumber: String(row.job_number ?? ''),
    jobName: text(row.job_name),
    supplier: text(row.supplier_name),
    latitude: coordinate(row.site_latitude, 90),
    longitude: coordinate(row.site_longitude, 180),
    dayLabel: formatInTimeZone(start, tz, 'EEEE, MMMM d'),
    pourTime: formatInTimeZone(start, tz, 'h:mm a'),
    whenLabel: `${formatInTimeZone(start, tz, 'EEEE, MMMM d')} at ${formatInTimeZone(start, tz, 'h:mm a')}`,
    arriveBy: arrive ? formatInTimeZone(arrive, tz, 'h:mm a') : null,
    siteLabel: String(row.site_label ?? ''),
    pourType: text(row.pour_type),
    volume: yards > 0 ? formatVolume(yards, toVolumeUnit(text(row.volume_unit))) : null,
    pumpSize: text(row.min_pump_size),
    timezone: tz,
    confirmedByDispatch: row.booking_status === 'confirmed',
  };
}

/** What /c/<token> shows. Opening the page never changes anything. */
export async function loadConfirmation(token: string): Promise<ConfirmationPageState> {
  if (!CONFIRMATION_TOKEN_PATTERN.test(token)) {
    log('warn', 'confirm_page', 'malformed_token');
    return { state: 'invalid' };
  }
  const admin = createAdminClient();
  if (!admin) {
    log('error', 'confirm_page', 'no_service_key');
    return { state: 'invalid' };
  }

  const { ip } = await callerAddress();
  if (!(await underLimit(admin, `view:${hashKey(ip)}`, VIEW_LIMIT))) {
    log('warn', 'confirm_page', 'rate_limited', { ipHash: hashKey(ip).slice(0, 12) });
    return { state: 'busy' };
  }

  const { data, error } = await admin.rpc('get_confirmation', { p_token: token });
  if (error) {
    log('error', 'confirm_page', 'read_failed', errorFields(error));
    throw error;
  }
  const row = (data ?? {}) as Record<string, unknown>;
  // A short hash of the token tells visits of the same link apart without storing the link.
  log('info', 'confirm_page', 'view', { state: String(row.state), job: String(row.job_number ?? ''), link: hashKey(token).slice(0, 12) });

  switch (row.state) {
    case 'active':
      return { state: 'active', details: toDetails(row) };
    case 'answered':
      return {
        state: 'answered',
        details: toDetails(row),
        answer: row.response === 'inspection' ? 'inspection' : 'confirmed',
        answeredAt: String(row.responded_at),
      };
    case 'expired':
    case 'closed':
      return {
        state: row.state,
        companyName: String(row.company_name ?? ''),
        companyPhone: text(row.company_phone) ? formatE164(String(row.company_phone)) : null,
        logoUrl: logoUrlFor(row.logo_path),
      };
    default:
      return { state: 'invalid' };
  }
}
