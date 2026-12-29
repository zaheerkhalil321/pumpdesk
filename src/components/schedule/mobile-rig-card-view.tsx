'use client';

import { Clock, MapPin, Plus, CheckCheck, CheckCircle2, AlertCircle, HardHat, Zap } from 'lucide-react';
import * as m from 'motion/react-m';
import { listItemMotion } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { PumpLane, ScheduleBooking } from './schedule-types';
import { clockFromHour } from '@/features/orders/mappers';
import { useVolumeUnit } from '@/components/providers/volume-unit-provider';
import { BookedByBadge } from './booked-by-badge';
import { BookingLiveBadge } from './booking-live-badge';
import { pumpDayOf } from './pump-day';
import { PumpIconTile } from './pump-icon-tile';
import { TruckPlaceLine } from './truck-place-line';

interface MobileRigCardViewProps {
  pumps: PumpLane[];
  bookings: ScheduleBooking[];
  /** The day's jobs before the search and filters, so a hidden job is not read as a free pump. */
  dayBookings: ScheduleBooking[];
  /** The day's jobs of every branch, for where each truck is now. */
  allBookings: ScheduleBooking[];
  onBookingClick: (booking: ScheduleBooking) => void;
  onSlotClick: (pumpId: string, hour: number) => void;
  /** The board's timezone, for the crew's live stage on each card. */
  timezone: string;
}

export function MobileRigCardView({
  pumps,
  bookings,
  dayBookings,
  allBookings,
  onBookingClick,
  onSlotClick,
  timezone,
}: MobileRigCardViewProps) {
  const volume = useVolumeUnit();
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-20">
      {pumps.map((pump) => {
        const pumpBookings = bookings.filter((b) => b.pumpId === pump.id);
        const hasBookings = pumpBookings.length > 0;
        const pumpDay = pumpDayOf(pump.id, dayBookings);

        return (
          <div
            key={pump.id}
            className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden transition-all"
          >
            {/* ── RIG HEADER CARD ── */}
            <div className="p-3.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <PumpIconTile isBusy={pumpDay.isBusy} className="size-9 rounded-lg" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-base sm:text-lg text-slate-900 tracking-tight truncate">
                      {pump.code}
                    </span>
                    {pumpBookings.length > 1 && (
                      <span className="text-[10px] font-semibold text-brand bg-brand-light border border-brand/20 px-1.5 py-0.5 rounded-full">
                        {pumpBookings.length} jobs
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 truncate leading-tight mt-0.5">
                    {pump.name}
                    {pump.sharedFrom && <span className="text-slate-400"> · From {pump.sharedFrom}</span>}
                  </p>
                  <TruckPlaceLine pumpId={pump.id} bookings={allBookings} timezone={timezone} className="mt-1 text-xs" />
                </div>
              </div>

              {/* Quick Add Button for this Rig */}
              <button
                type="button"
                onClick={() => onSlotClick(pump.id, 7)}
                className="h-8 w-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-brand hover:border-brand/40 shadow-2xs transition-colors cursor-pointer active:scale-95 shrink-0"
                title={`Book pour on ${pump.code}`}
                aria-label={`Book pour on ${pump.code}`}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {/* ── RIG BOOKINGS / POUR ORDERS ── */}
            <div
              className={cn(
                'p-3.5',
                hasBookings
                  ? 'flex items-stretch gap-3 overflow-x-auto scrollbar-thin snap-x snap-mandatory scroll-px-3.5'
                  : 'space-y-2.5',
              )}
            >
              {hasBookings ? (
                pumpBookings.map((booking) => {
                  const isDispatched = booking.dispatchStatus === 'dispatched';
                  const isDraft = booking.dispatchStatus === 'draft' || (!booking.dispatchStatus && booking.operator);

                  // Clock times keep their minutes, e.g. 1:00 PM to 3:30 PM for a 2.5 hour pour.
                  const startFormatted = clockFromHour(booking.pourHour);
                  const endFormatted = clockFromHour(booking.pourHour + booking.pourHours);

                  return (
                    <m.div
                      key={booking.id}
                      // Cards fade in when the day changes.
                      {...listItemMotion()}
                      onClick={() => onBookingClick(booking)}
                      className={cn(
                        'p-3.5 rounded-xl border transition-[border-color,box-shadow,scale] cursor-pointer group hover:shadow-xs active:scale-99',
                        'w-[84%] sm:w-[320px] shrink-0 snap-start',
                        isDispatched
                          ? 'border-emerald-200/80 bg-emerald-50/20 hover:border-emerald-300'
                          : isDraft
                            ? 'border-amber-200/80 bg-amber-50/20 hover:border-amber-300'
                            : 'border-rose-200/80 bg-rose-50/20 hover:border-rose-300',
                      )}
                    >
                      {/* Customer & status. Only these two lines share their width with the pills on the right. */}
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 break-words text-base font-bold leading-snug text-slate-900 transition-colors group-hover:text-brand">
                          {booking.customerName}
                        </span>
                        {isDispatched ? (
                          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-100/70 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                            {booking.acknowledgedAt ? <CheckCheck className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                            <span>{booking.acknowledgedAt ? 'Acknowledged' : 'Dispatched'}</span>
                          </span>
                        ) : isDraft ? (
                          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-100/70 px-2 py-0.5 text-xs font-semibold text-amber-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            <span>Draft</span>
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-rose-200 bg-rose-100/70 px-2 py-0.5 text-xs font-semibold text-rose-700">
                            <AlertCircle className="h-3 w-3" />
                            <span>Operator Needed</span>
                          </span>
                        )}
                      </div>

                      {/* Order # & volume */}
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="font-mono text-sm text-slate-500">{booking.orderNumber}</span>
                        {booking.volumeYards > 0 && (
                          <span className="shrink-0 whitespace-nowrap text-sm font-bold text-slate-800">
                            {volume.format(booking.volumeYards)}
                          </span>
                        )}
                      </div>

                      {/* Time, site, power lines and operator, each across the whole card */}
                      <div className="mt-2 space-y-1.5 text-sm">
                        <div className="flex items-center gap-2">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="whitespace-nowrap font-semibold text-slate-800">
                            {startFormatted} – {endFormatted}
                          </span>
                        </div>

                        {/* The whole job site address, wrapped rather than cut off */}
                        <div className="flex items-start gap-2 text-slate-600">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-words">{booking.address || booking.jobSiteName}</span>
                        </div>

                        <BookedByBadge branch={booking.bookedByBranch} />

                        {booking.linesOnSite && (
                          <div className="flex items-center gap-2 font-bold text-red-600">
                            <Zap className="h-3.5 w-3.5 shrink-0" />
                            <span>Power lines on site</span>
                          </div>
                        )}

                        {/* Assigned operator for this pour, with the crew's live stage */}
                        {booking.operator && (
                          <div className="flex items-center gap-2 font-medium text-slate-800">
                            <HardHat className="h-3.5 w-3.5 shrink-0 text-brand" />
                            <span className="min-w-0 break-words">{booking.operator}</span>
                            <span className="shrink-0">
                              <BookingLiveBadge booking={booking} timezone={timezone} />
                            </span>
                          </div>
                        )}
                      </div>
                    </m.div>
                  );
                })
              ) : (
                /* Empty state for this Rig */
                <div className="p-3.5 rounded-xl border border-dashed border-slate-200 text-center flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-400 font-medium">
                    {pumpDay.isBusy ? `No matches (${pumpDay.label})` : 'No pours scheduled'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSlotClick(pump.id, 7)}
                    className="text-xs font-semibold text-brand hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Book pour</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
