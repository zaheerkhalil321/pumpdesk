import type { DayBlock } from '@/features/orders/types';

type TravelBlock = Pick<DayBlock, 'id' | 'pumpId' | 'startHour' | 'durationHours'> & {
  /** Drive time into this job. */
  travelMinutes?: number;
  /** Only a linked job drives from the job before it. */
  linkedToPrevious?: boolean;
};

interface TravelSlot {
  pumpId: string;
  /** The whole block: prep before the pour through clean-up. */
  startHour: number;
  durationHours: number;
  /** Prep before the pour, in hours. Used to work out where the pour should move to. */
  prepHours: number;
  /** Drive time into this job. */
  travelMinutes: number;
  /** Whether the crew drives straight from the job before (kept for callers; clashes are checked either way). */
  linked?: boolean;
  ignoreId?: string;
}

export interface TravelClash<T extends TravelBlock> {
  /** previous: the job before this one runs too late. next: this job runs into the job after it. */
  kind: 'previous' | 'next';
  other: T;
  /** Minutes between the two jobs. Negative when they overlap. */
  gapMinutes: number;
  travelMinutes: number;
  /** For "previous": the earliest pour time that leaves enough travel time, in hours past midnight. */
  suggestedPourHour: number | null;
}

const QUARTER = 0.25;
const roundUpToQuarter = (hours: number) => Math.ceil(hours / QUARTER - 1e-9) * QUARTER;

/**
 * Checks the travel time between jobs on one pump: from the job before to this one,
 * and from this one to the job after it. Returns the first problem, or null.
 * A clash is a warning only: dispatchers can still keep the times they chose.
 */
/** Where and when an order sits on the board, as far as drive time between jobs goes. */
export interface TravelPlacement {
  pumpId: string | null;
  /** yyyy-MM-dd */
  date: string;
  /** The pour time, e.g. "9:00 AM" or an hour as a number. */
  pour: string | number;
  site: string;
  /** Prep through clean-up, in minutes. */
  totalMinutes: number;
}

/**
 * True when an edit leaves the order where it was: same pump, day, pour time and site, and no longer
 * than before. Then a short drive to the next job is the one dispatch already saw, so changing only
 * the yards or a note doesn't ask about it again.
 */
export function keepsTravelPlacement(saved: TravelPlacement, next: TravelPlacement): boolean {
  return (
    saved.pumpId === next.pumpId &&
    saved.date === next.date &&
    saved.pour === next.pour &&
    saved.site.trim() === next.site.trim() &&
    next.totalMinutes <= saved.totalMinutes
  );
}

export function findTravelClash<T extends TravelBlock>(bookings: T[], slot: TravelSlot): TravelClash<T> | null {
  const others = bookings
    .filter((b) => b.pumpId === slot.pumpId && b.id !== slot.ignoreId)
    .sort((a, b) => a.startHour - b.startHour);
  const slotEnd = slot.startHour + slot.durationHours;

  const previous = others.filter((b) => b.startHour <= slot.startHour).pop();
  if (previous) {
    const gapMinutes = Math.round((slot.startHour - (previous.startHour + previous.durationHours)) * 60);
    if (gapMinutes < slot.travelMinutes) {
      const earliestBlockStart = previous.startHour + previous.durationHours + slot.travelMinutes / 60;
      return {
        kind: 'previous',
        other: previous,
        gapMinutes,
        travelMinutes: slot.travelMinutes,
        suggestedPourHour: roundUpToQuarter(earliestBlockStart + slot.prepHours),
      };
    }
  }

  const next = others.find((b) => b.startHour > slot.startHour);
  if (next) {
    const travelMinutes = next.travelMinutes ?? 0;
    const gapMinutes = Math.round((next.startHour - slotEnd) * 60);
    if (gapMinutes < travelMinutes) {
      return { kind: 'next', other: next, gapMinutes, travelMinutes, suggestedPourHour: null };
    }
  }
  return null;
}


/** The job a pump drives from to reach a linked one: the latest one that starts before it, or null for the shop. */
export function previousBlock<T extends Pick<DayBlock, 'id' | 'pumpId' | 'startHour'>>(
  bookings: T[],
  pumpId: string,
  startHour: number,
  ignoreId?: string,
): T | null {
  return (
    bookings
      .filter((b) => b.pumpId === pumpId && b.id !== ignoreId && b.startHour < startHour)
      .sort((a, b) => a.startHour - b.startHour)
      .pop() ?? null
  );
}

/**
 * The longest gap, in hours, between the end of the pump's job before and the start of this one for
 * the crew to drive straight between them. A longer gap means the truck goes back to the yard.
 */
export const LINK_WINDOW_HOURS = 2;

/**
 * The job before this one that the crew could drive straight from: the pump's previous job on the
 * day, when it ends no more than LINK_WINDOW_HOURS before this one starts. Null means the crew
 * starts from the yard or branch, so there is nothing to ask.
 */
export function linkablePreviousBlock<T extends Pick<DayBlock, 'id' | 'pumpId' | 'startHour' | 'durationHours'>>(
  bookings: T[],
  pumpId: string,
  startHour: number,
  ignoreId?: string,
): T | null {
  const previous = previousBlock(bookings, pumpId, startHour, ignoreId);
  if (!previous) return null;
  const gapHours = startHour - (previous.startHour + previous.durationHours);
  return gapHours <= LINK_WINDOW_HOURS ? previous : null;
}

/** Where the operator drives from into a job: the pump's job before it, or the yard or branch. */
export type StartingPoint = 'previous' | 'yard';

/**
 * The admin's answer for the job that comes before this one now. An answer about another job does not count,
 * so a new pump, day or time that brings a different previous job asks again. An order being edited starts
 * from what was saved. Null means not answered yet (or no job comes before, so there is nothing to ask).
 */
export function resolveStartingPoint({
  previousId,
  answer,
  saved,
}: {
  previousId: string | null;
  answer: { previousId: string; value: StartingPoint } | null;
  /** The order's saved answer, while it is still on the same pump and day. */
  saved: { linkedToPrevious: boolean } | null;
}): StartingPoint | null {
  if (!previousId) return null;
  if (answer?.previousId === previousId) return answer.value;
  if (saved) return saved.linkedToPrevious ? 'previous' : 'yard';
  return null;
}

/** A job as far as "which job comes before this one on the pump" is concerned. */
export interface PumpJob {
  id: string;
  /** The pump the job is on. Null when it has none. */
  pumpId: string | null;
  /** The local day of the pour, yyyy-MM-dd. */
  serviceDate: string;
  /** The pour's start, as an ISO instant. */
  scheduledStart: string;
  siteLabel: string;
  bookingStatus: string;
  /** Set when the order was deleted. */
  deletedAt?: string | null;
}

/** The place and time a job is being moved to. */
export interface PumpSlot {
  pumpId: string;
  serviceDate: string;
  scheduledStart: string;
  /** The job being saved, which is never its own neighbour. */
  ignoreId?: string;
}

function onSamePumpDay<T extends PumpJob>(jobs: T[], slot: PumpSlot): T[] {
  return jobs.filter(
    (job) =>
      job.pumpId === slot.pumpId &&
      job.serviceDate === slot.serviceDate &&
      job.id !== slot.ignoreId &&
      job.bookingStatus !== 'cancelled' &&
      !job.deletedAt,
  );
}

/**
 * The job the crew drives from to reach this one: on the same pump and day, not cancelled or deleted,
 * the latest one that starts earlier. Null when this is the pump's first job of the day.
 */
export function findPreviousJob<T extends PumpJob>(jobs: T[], slot: PumpSlot): T | null {
  const start = Date.parse(slot.scheduledStart);
  return (
    onSamePumpDay(jobs, slot)
      .filter((job) => Date.parse(job.scheduledStart) < start)
      .sort((a, b) => Date.parse(a.scheduledStart) - Date.parse(b.scheduledStart))
      .pop() ?? null
  );
}

/** The job that follows this one on the pump that day: the earliest one that starts later. */
export function findNextJob<T extends PumpJob>(jobs: T[], slot: PumpSlot): T | null {
  const start = Date.parse(slot.scheduledStart);
  return (
    onSamePumpDay(jobs, slot)
      .filter((job) => Date.parse(job.scheduledStart) > start)
      .sort((a, b) => Date.parse(a.scheduledStart) - Date.parse(b.scheduledStart))
      .shift() ?? null
  );
}
