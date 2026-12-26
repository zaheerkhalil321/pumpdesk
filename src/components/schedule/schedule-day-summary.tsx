'use client';

import type { ReactNode } from 'react';
import { format, parseISO } from 'date-fns';

import { TickingClock } from '@/components/schedule/ticking-clock';
import { weekRange } from '@/features/orders/week';
import { cn } from '@/lib/utils';

type ChipTone = 'neutral' | 'dispatched' | 'draft' | 'needsOperator';

const CHIP_CLASSES: Record<ChipTone, { chip: string; dot: string | null }> = {
  neutral: { chip: 'border-border bg-muted text-foreground', dot: null },
  dispatched: { chip: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  draft: { chip: 'border-amber-200 bg-amber-50 text-amber-800', dot: 'bg-amber-500 animate-pulse' },
  needsOperator: { chip: 'border-rose-200 bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
};

function SummaryChip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  const { chip, dot } = CHIP_CLASSES[tone];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums', chip)}>
      {dot && <span aria-hidden className={cn('size-1.5 rounded-full', dot)} />}
      {children}
    </span>
  );
}

interface ScheduleDaySummaryProps {
  /** The day shown and today, both yyyy-MM-dd in the board's timezone. */
  date: string;
  todayIso: string;
  isWeek: boolean;
  /** The day's jobs are still on their way: no count yet, rather than a wrong "No jobs". */
  isLoading: boolean;
  /** A search or filter is on, so an empty board does not mean an empty day. */
  isFiltered: boolean;
  timezone: string;
  jobCount: number;
  dispatchedCount: number;
  draftCount: number;
  needsOperatorCount: number;
}

/** The line over the board: which day this is, how its jobs stand, and the board's own clock on the right. */
export function ScheduleDaySummary({
  date,
  todayIso,
  isWeek,
  isLoading,
  isFiltered,
  timezone,
  jobCount,
  dispatchedCount,
  draftCount,
  needsOperatorCount,
}: ScheduleDaySummaryProps) {
  const title = isWeek ? `Week of ${format(parseISO(weekRange(date).days[0]), 'MMMM d')}` : format(parseISO(date), 'EEEE, MMMM d');

  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="text-sm font-bold tracking-tight text-foreground">{title}</h2>
      {!isWeek && date === todayIso && (
        <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">Today</span>
      )}

      {!isLoading && (
        <>
          <SummaryChip tone="neutral">
            {jobCount > 0 ? `${jobCount} ${jobCount === 1 ? 'job' : 'jobs'}` : isFiltered ? `No matches this ${isWeek ? 'week' : 'day'}` : 'No jobs'}
          </SummaryChip>
          {dispatchedCount > 0 && <SummaryChip tone="dispatched">{dispatchedCount} dispatched</SummaryChip>}
          {draftCount > 0 && <SummaryChip tone="draft">{draftCount} draft</SummaryChip>}
          {needsOperatorCount > 0 && (
            <SummaryChip tone="needsOperator">
              {needsOperatorCount} {needsOperatorCount === 1 ? 'needs' : 'need'} operator
            </SummaryChip>
          )}
        </>
      )}

      <TickingClock timezone={timezone} className="ml-auto" />
    </div>
  );
}
