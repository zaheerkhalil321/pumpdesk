'use client';

import { formatInTimeZone } from 'date-fns-tz';

import { useCompanyTimezone } from '@/components/providers/timezone-provider';
import { useNowSecond } from '@/hooks/use-now';
import { otherZoneLabel, timezoneName } from '@/lib/us-timezones';
import { cn } from '@/lib/utils';

/** The colon of a digital watch: on for one second, dim for the next. */
function Colon({ isLit }: { isLit: boolean }) {
  return (
    <span className={cn('px-0.5 pb-0.5 transition-opacity duration-200 motion-reduce:opacity-100', isLit ? 'opacity-100' : 'opacity-25')}>
      :
    </span>
  );
}

/**
 * The board's own clock, ticking by the second: the picked branch's time, or the company's for all
 * branches. It names the zone only when that branch's clock differs from the company's. Only this small
 * clock redraws every second, not the board around it.
 */
export function TickingClock({ timezone, className }: { timezone: string; className?: string }) {
  const companyZone = useCompanyTimezone();
  const now = useNowSecond();
  if (now === null) return null;

  const [hours, minutes, seconds, period] = formatInTimeZone(now, timezone, 'h mm ss a').split(' ');
  const zone = timezoneName(timezone);
  const zoneLabel = otherZoneLabel(timezone, companyZone);
  const isLit = (now / 1000) % 2 === 0;

  return (
    <span
      title={zone}
      className={cn(
        'inline-flex h-6 items-center rounded-full border border-border bg-card px-3 text-sm leading-none font-bold tabular-nums text-foreground shadow-2xs',
        className,
      )}
    >
      <span className="sr-only">{`${hours}:${minutes} ${period} ${zone}`}</span>
      <span aria-hidden className="inline-flex items-center">
        {hours}
        <Colon isLit={isLit} />
        {minutes}
        <Colon isLit={isLit} />
        <span className="text-brand">{seconds}</span>
        <span className="ml-1.5 font-semibold text-muted-foreground">
          {period}
          {zoneLabel && ` ${zoneLabel}`}
        </span>
      </span>
    </span>
  );
}
