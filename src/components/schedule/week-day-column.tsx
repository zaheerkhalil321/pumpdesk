'use client';

import { format, parseISO } from 'date-fns';

import { WeekJobCard } from '@/components/schedule/week-job-card';
import { useVolumeUnit } from '@/components/providers/volume-unit-provider';
import { cn } from '@/lib/utils';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';

interface WeekDayColumnProps {
  /** The day, yyyy-MM-dd. */
  day: string;
  isToday: boolean;
  /** Has this day already gone by. Its heading is dimmed a little. */
  isPast: boolean;
  jobs: ScheduleBooking[];
  loaded: boolean;
  /** A search or filter is on, so an empty column does not mean a free day. */
  isFiltered: boolean;
  onBookingClick: (booking: ScheduleBooking) => void;
}

/** One day of the week view: a round date, the weekday and the day's yards, a job count chip, then the jobs. */
export function WeekDayColumn({ day, isToday, isPast, jobs, loaded, isFiltered, onBookingClick }: WeekDayColumnProps) {
  const volume = useVolumeUnit();
  const date = parseISO(day);
  const yards = jobs.reduce((sum, job) => sum + (job.volumeYards > 0 ? job.volumeYards : 0), 0);

  return (
    <div className={cn('flex min-w-0 flex-col', isToday && 'bg-brand-light/30')}>
      <div className={cn('flex items-center gap-2 border-b border-border px-2.5 py-2.5', isPast && !isToday && 'opacity-60')}>
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base font-bold tabular-nums',
            isToday ? 'bg-brand text-white shadow-sm' : 'bg-muted text-foreground',
          )}
        >
          {format(date, 'd')}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className={cn('text-xs font-bold', isToday ? 'text-brand' : 'text-foreground')}>
            {isToday ? 'Today' : format(date, 'EEE')}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {jobs.length === 0 ? (isFiltered ? 'No matches' : 'No jobs') : yards > 0 ? volume.short(yards) : format(date, 'MMM d')}
          </p>
        </div>
        {jobs.length > 0 && (
          <span className="shrink-0 rounded-full bg-brand-light px-2 py-0.5 text-[11px] font-bold text-brand">{jobs.length}</span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-1.5 lg:min-h-72">
        {!loaded ? (
          <div aria-label="Loading" className="h-16 animate-pulse rounded-lg bg-muted" />
        ) : (
          jobs.map((booking) => <WeekJobCard key={booking.id} booking={booking} onClick={onBookingClick} />)
        )}
      </div>
    </div>
  );
}
