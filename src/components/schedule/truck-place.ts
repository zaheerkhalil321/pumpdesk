import { nowForBooking, type BoardNow, type StageTone } from '@/components/schedule/live-status';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';
import { parseUsAddress } from '@/features/orders/address';

export interface TruckPlace {
  /** e.g. "Pumping in Thomaston", "Driving to Camden" or "At the shop". */
  label: string;
  /** When the operator tapped that step, e.g. "9:40 AM". */
  since?: string;
  orderNumber: string;
  jobId?: string;
  /** The job site's address, or what was typed for it. */
  address: string;
  /** Where on the map: at its yard, at the job site or on the way to it, or somewhere we can't know. */
  spot: 'shop' | 'site' | 'unknown';
  tone: StageTone;
}

/** The job's town, or what dispatch typed for the site when it has no town to read. `at` is "in" or "at" it. */
function siteOf(booking: ScheduleBooking): { name: string; at: string } {
  const town = parseUsAddress(booking.address ?? booking.jobSiteName)?.city;
  return town ? { name: town, at: `in ${town}` } : { name: booking.jobSiteName, at: `at ${booking.jobSiteName}` };
}

function placeOn(booking: ScheduleBooking): Pick<TruckPlace, 'label' | 'tone' | 'spot'> | null {
  const site = siteOf(booking);
  switch (booking.fieldStatus) {
    case 'at_shop':
      return { label: 'At the shop', tone: 'at_shop', spot: 'shop' };
    case 'en_route':
      return { label: `Driving to ${site.name}`, tone: 'en_route', spot: 'site' };
    case 'on_site':
      return { label: `On site ${site.at}`, tone: 'on_site', spot: 'site' };
    case 'pumping':
      return { label: `Pumping ${site.at}`, tone: 'pumping', spot: 'site' };
    case 'washout':
      return { label: `Cleaning up ${site.at}`, tone: 'on_site', spot: 'site' };
    case 'returning':
      return booking.nextJobNumber
        ? { label: 'Driving to next job', tone: 'en_route', spot: 'unknown' }
        : { label: `Left ${site.name}`, tone: 'returning', spot: 'unknown' };
    case 'done':
      return { label: `Left ${site.name}`, tone: 'done', spot: 'unknown' };
    default:
      return null;
  }
}

/**
 * Where a truck is now, from the steps its operator taps in the phone app (not GPS). The last job of today
 * that has started moving says it. Null on any other day, and before the first step: never a guess.
 */
export function truckPlaceOf(pumpId: string, bookings: readonly ScheduleBooking[], boardNow: BoardNow | null): TruckPlace | null {
  const latest = bookings
    .filter((b) => b.pumpId === pumpId && (b.fieldStatus ?? 'scheduled') !== 'scheduled')
    .filter((b) => {
      const now = nowForBooking(b, boardNow);
      return now !== null && b.serviceDate === now.date;
    })
    // Last night's job, once left, says nothing about today.
    .filter((b) => !b.continuesFromDay || (b.fieldStatus !== 'returning' && b.fieldStatus !== 'done'))
    .sort((a, b) => b.startHour - a.startHour)[0];

  const place = latest && placeOn(latest);
  if (!place) return null;
  return {
    ...place,
    since: latest.fieldStatusSince,
    orderNumber: latest.orderNumber,
    jobId: latest.jobId,
    address: latest.address ?? latest.jobSiteName,
  };
}
