import type { ClockEntry } from '@/api/types';
import { startOfDayInZone } from '@/lib/dates';

export const DAY_MS = 24 * 60 * 60 * 1000;

export type ClockAction = 'clock_in' | 'clock_out';

/** Worked milliseconds of `entries` that fall inside [from, to). A running shift counts up to `now`. */
export function workedBetween(entries: ClockEntry[], from: Date, to: Date, now: number): number {
  return entries.reduce((sum, entry) => {
    const start = Math.max(new Date(entry.clockedInAt).getTime(), from.getTime());
    const end = Math.min(entry.clockedOutAt ? new Date(entry.clockedOutAt).getTime() : now, to.getTime());
    return end > start ? sum + (end - start) : sum;
  }, 0);
}

export function findOpenEntry(entries: ClockEntry[]): ClockEntry | null {
  return entries.find((e) => !e.clockedOutAt) ?? null;
}

/** Midnight to the next midnight in `timeZone`, for the day that holds `date`. */
export function dayRange(date: Date, timeZone: string): { from: Date; to: Date } {
  return { from: startOfDayInZone(date, timeZone), to: startOfDayInZone(date, timeZone, 1) };
}

/** A week as a range [weekStart, next Monday), in `timeZone`. */
export function weekRange(weekStart: Date, timeZone: string): { from: Date; to: Date } {
  return { from: weekStart, to: startOfDayInZone(weekStart, timeZone, 7) };
}

/**
 * What the shift list looks like once a clock tap is applied. Safe to apply twice: the same tap
 * never opens a second shift or re-closes a closed one, so it can be laid over fresh server data
 * while the tap is still waiting in the outbox.
 */
export function applyClockAction(entries: ClockEntry[], action: ClockAction, at: string): ClockEntry[] {
  const open = findOpenEntry(entries);
  if (action === 'clock_in') {
    if (open || entries.some((e) => e.clockedInAt === at)) return entries;
    const entry: ClockEntry = { id: `pending-${at}`, clockedInAt: at, clockedOutAt: null, breakMinutes: 0, jobId: null };
    return [...entries, entry];
  }
  if (!open) return entries;
  return entries.map((e) => (e === open ? { ...e, clockedOutAt: at } : e));
}

/** True when a shift from `entry` overlaps [from, to). */
export function overlapsRange(entry: ClockEntry, from: Date, to: Date, now: number): boolean {
  return (
    new Date(entry.clockedInAt).getTime() < to.getTime() &&
    (entry.clockedOutAt ? new Date(entry.clockedOutAt).getTime() : now) > from.getTime()
  );
}
