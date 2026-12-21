import { format } from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';

export const DEFAULT_TIMEZONE = 'America/New_York';

export function formatTimeInZone(
  isoDate: string | Date,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  try {
    const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
    const zoned = toZonedTime(date, timeZone);
    return format(zoned, 'h:mm a');
  } catch {
    return '';
  }
}

export function formatDateInZone(
  isoDate: string | Date,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  try {
    const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
    const zoned = toZonedTime(date, timeZone);
    return format(zoned, 'EEEE, MMMM d');
  } catch {
    return '';
  }
}

export function formatShortDateInZone(
  isoDate: string | Date,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  try {
    const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
    const zoned = toZonedTime(date, timeZone);
    return format(zoned, 'MMM d');
  } catch {
    return '';
  }
}

export function isSameDayInZone(
  iso1: string | Date,
  iso2: string | Date,
  timeZone: string = DEFAULT_TIMEZONE
): boolean {
  try {
    const d1 = typeof iso1 === 'string' ? new Date(iso1) : iso1;
    const d2 = typeof iso2 === 'string' ? new Date(iso2) : iso2;
    const z1 = toZonedTime(d1, timeZone);
    const z2 = toZonedTime(d2, timeZone);
    return (
      z1.getFullYear() === z2.getFullYear() &&
      z1.getMonth() === z2.getMonth() &&
      z1.getDate() === z2.getDate()
    );
  } catch {
    return false;
  }
}

// The native time picker shows the phone's local clock. To show a time in the job's time zone, we
// hand it a Date whose local clock reads the job-zone wall time, and convert back when saving.
export function toPickerDate(
  iso: string | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): Date {
  const date = iso ? (typeof iso === 'string' ? new Date(iso) : iso) : new Date();
  return toZonedTime(date, timeZone);
}

/** A pour still counts as "now" this long after it starts; later, the ticket is being filled in afterwards. */
const POUR_SPAN_MS = 16 * 60 * 60 * 1000;

/**
 * Where the time picker opens for a ticket time that is not set yet. During the pour (or earlier that day)
 * it is now. A ticket filled in on another day opens on the pour's own day, so it is not dated today.
 */
export function unsetTicketTime(pourStartsAt: string, now: Date, timeZone: string): string {
  const sincePour = now.getTime() - new Date(pourStartsAt).getTime();
  const isPourTime = sincePour >= 0 && sincePour < POUR_SPAN_MS;
  return isPourTime || isSameDayInZone(now, pourStartsAt, timeZone) ? now.toISOString() : pourStartsAt;
}

export function fromPickerDate(
  pickerDate: Date,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  return fromZonedTime(pickerDate, timeZone).toISOString();
}

/** Elapsed time as "M:SS" or "H:MM:SS" (never negative). */
export function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${ss}`;
  }
  return `${minutes}:${ss}`;
}

/** Worked time as "0h 00m". */
export function formatHoursMinutes(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${String(minutes).padStart(2, '0')}m`;
}

/** Midnight `days` days after the day that holds `date`, on the clock of `timeZone`. Right across clock changes. */
export function startOfDayInZone(date: Date, timeZone: string, days = 0): Date {
  const wall = toZonedTime(date, timeZone);
  return fromZonedTime(new Date(wall.getFullYear(), wall.getMonth(), wall.getDate() + days), timeZone);
}

/** Monday 00:00 in `timeZone` of the week that holds `date`. */
export function startOfWeekInZone(date: Date, timeZone: string): Date {
  const daysSinceMonday = (toZonedTime(date, timeZone).getDay() + 6) % 7;
  return startOfDayInZone(date, timeZone, -daysSinceMonday);
}

/** A Monday-to-Sunday week as "Sep 21–27, 2026" or "Nov 30 – Dec 6, 2026". */
export function formatWeekRange(weekStart: Date, timeZone: string): string {
  const start = toZonedTime(weekStart, timeZone);
  const end = toZonedTime(startOfDayInZone(weekStart, timeZone, 6), timeZone);
  return start.getMonth() === end.getMonth()
    ? `${format(start, 'MMM d')}–${format(end, 'd, yyyy')}`
    : `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`;
}

/** "Thu, Nov 19" */
export function formatDayLabelInZone(date: Date, timeZone: string): string {
  return format(toZonedTime(date, timeZone), 'EEE, MMM d');
}
