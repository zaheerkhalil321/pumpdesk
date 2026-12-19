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

/** A short clock with its zone, e.g. "Thu 6:42 AM EST" (EDT in summer). */
export function clockText(at: Date, timezone: string): string {
  return formatInTimeZone(at, timezone, 'EEE h:mm a zzz');
}
