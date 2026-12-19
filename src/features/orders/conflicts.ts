import { clockFromHour } from '@/features/orders/mappers';
import type { DayBlock } from '@/features/orders/types';

interface Slot {
  pumpId: string;
  startHour: number;
  durationHours: number;
  /** An order that is being moved or edited never conflicts with itself. */
  ignoreId?: string;
}

/**
 * The first order on the same pump whose time overlaps the slot, or null.
 * A conflict is a warning only: dispatchers often pencil in times while planning.
 */
export function findOverlap<T extends Pick<DayBlock, 'id' | 'pumpId' | 'startHour' | 'durationHours'>>(
  bookings: T[],
  slot: Slot,
): T | null {
  const end = slot.startHour + slot.durationHours;
  return (
    bookings.find(
      (b) =>
        b.pumpId === slot.pumpId &&
        b.id !== slot.ignoreId &&
        slot.startHour < b.startHour + b.durationHours &&
        b.startHour < end,
    ) ?? null
  );
}

/**
 * When a clashing order runs, for the warning: "from 7:00 AM to 9:00 AM". The after-midnight part of
 * an overnight order says it began the night before; a next-morning order says so too.
 */
export function clashTimeLabel(b: {
  startHour: number;
  durationHours: number;
  continuesFromDay?: string;
  pourTimeLabel?: string;
}): string {
  const end = b.startHour + b.durationHours;
  if (b.continuesFromDay) return `from ${b.pourTimeLabel ?? 'late'} the night before to ${clockFromHour(end)}`;
  if (b.startHour >= 24) return `from ${clockFromHour(b.startHour - 24)} to ${clockFromHour(end - 24)} the next morning`;
  return `from ${clockFromHour(b.startHour)} to ${clockFromHour(end % 24)}`;
}

/**
 * The pour hour for a new booking on an empty hour of the board. Prep comes before the pour, so right after
 * another job (or midnight) the pour moves later, to the next quarter hour that leaves the whole prep free.
 */
export function pourHourForSlot(
  slotHour: number,
  pumpBlocks: readonly Pick<DayBlock, 'startHour' | 'durationHours'>[],
  prepHours: number,
): number {
  const freeFrom = Math.max(0, ...pumpBlocks.filter((b) => b.startHour <= slotHour).map((b) => b.startHour + b.durationHours));
  return Math.max(slotHour, Math.ceil((freeFrom + prepHours) * 4 - 1e-9) / 4);
}
