'use client';

import { addDays, format, parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { WeekDayColumn } from '@/components/schedule/week-day-column';
import { groupByDay, weekRange } from '@/features/orders/week';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';

interface WeekBoardProps {
  /** Any day of the week to show (yyyy-MM-dd). The week runs Monday to Sunday around it. */
  date: string;
  /** Today in the company's timezone (yyyy-MM-dd), to highlight. */
  todayIso: string;
  /** The week's jobs, already filtered by the board's pump filter, operator filter and search. */
  bookings: ScheduleBooking[];
  /** False while the week's jobs are still loading. */
  loaded: boolean;
  /** A search or filter is on, so an empty day is not a free day. */
  isFiltered: boolean;
  onBookingClick: (booking: ScheduleBooking) => void;
  /** Called with the day to open: a week earlier or later, or today. */
  onDateChange: (date: Date) => void;
}

/** The week view: one column per day on wide screens, one stacked section per day on small ones. No hour grid. */
export function WeekBoard({ date, todayIso, bookings, loaded, isFiltered, onBookingClick, onDateChange }: WeekBoardProps) {
  const { days } = weekRange(date);
  const byDay = groupByDay(bookings, days);
  const first = parseISO(days[0]);
  const last = parseISO(days[6]);
  const label =
    format(first, 'M') === format(last, 'M')
      ? `${format(first, 'MMM d')} – ${format(last, 'd, yyyy')}`
      : `${format(first, 'MMM d')} – ${format(last, 'MMM d, yyyy')}`;

  const arrow =
    'flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-2xs transition-colors hover:border-brand/40 hover:text-brand';

  return (
    <section aria-label="Week view" className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Previous week" onClick={() => onDateChange(addDays(first, -7))} className={arrow}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <h2 className="min-w-36 text-center text-sm font-bold text-foreground">{label}</h2>
        <button type="button" aria-label="Next week" onClick={() => onDateChange(addDays(first, 7))} className={arrow}>
          <ChevronRight className="h-4 w-4" />
        </button>
        {!days.includes(todayIso) && (
          <button
            type="button"
            onClick={() => onDateChange(parseISO(todayIso))}
            className="ml-1 cursor-pointer text-xs font-semibold text-brand hover:underline"
          >
            This week
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-7 lg:divide-x lg:divide-y-0">
        {days.map((day) => (
          <WeekDayColumn
            key={day}
            day={day}
            isToday={day === todayIso}
            isPast={day < todayIso}
            jobs={byDay[day]}
            loaded={loaded}
            isFiltered={isFiltered}
            onBookingClick={onBookingClick}
          />
        ))}
      </div>
    </section>
  );
}
