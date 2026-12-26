import { formatInTimeZone } from 'date-fns-tz';

export function formatDate(
  date: string | Date,
  options?: Intl.DateTimeFormatOptions
) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    ...options,
  }).format(new Date(date));
}

/** True for a real calendar day as yyyy-MM-dd, 2000 to 2099: not "2026-02-31", nor a mistyped address. */
export function isIsoDay(value: string): boolean {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

/** A short clock with its zone, e.g. "Thu 6:42 AM EST" (EDT in summer). */
export function clockText(at: Date, timezone: string): string {
  return formatInTimeZone(at, timezone, 'EEE h:mm a zzz');
}
