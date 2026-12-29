'use client';

import { MapPin } from 'lucide-react';

import type { StageTone } from '@/components/schedule/live-status';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';
import { truckPlaceOf, type TruckPlace } from '@/components/schedule/truck-place';
import { useBoardClock } from '@/components/schedule/use-board-clock';
import { cn } from '@/lib/utils';

/** The same colour per stage as the badge on the job's card. */
const TONE_CLASSES: Record<StageTone, string> = {
  at_shop: 'text-indigo-700',
  en_route: 'text-sky-700',
  on_site: 'text-violet-700',
  pumping: 'text-emerald-700',
  returning: 'text-orange-700',
  late: 'text-rose-700',
  done: 'text-slate-500',
};

/** "Pumping in Thomaston" in its stage's colour, with a pin before it. */
export function TruckPlaceText({ place, className }: { place: TruckPlace; className?: string }) {
  return (
    <p
      className={cn('flex items-start gap-1 text-[11px] font-semibold leading-tight', TONE_CLASSES[place.tone], className)}
      title={`${place.label}${place.since ? ` since ${place.since}` : ''} (${place.orderNumber})`}
    >
      <MapPin className="mt-px size-3 shrink-0" />
      <span className="line-clamp-2 min-w-0 break-words">{place.label}</span>
    </p>
  );
}

interface TruckPlaceLineProps {
  pumpId: string;
  /** Every branch's jobs on the day shown: the truck may be out for another branch. */
  bookings: readonly ScheduleBooking[];
  timezone: string;
  className?: string;
}

/** Where the truck is now, under its name: "Pumping in Thomaston". Nothing until its operator taps a step. */
export function TruckPlaceLine({ pumpId, bookings, timezone, className }: TruckPlaceLineProps) {
  const now = useBoardClock(timezone);
  const place = truckPlaceOf(pumpId, bookings, now);
  return place && <TruckPlaceText place={place} className={className} />;
}
