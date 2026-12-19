'use client';

import { formatInTimeZone, getTimezoneOffset } from 'date-fns-tz';

import { useCompanyTimezone } from '@/components/providers/timezone-provider';
import { useNow } from '@/components/schedule/use-board-clock';
import { timezoneShort } from '@/lib/us-timezones';
import { cn } from '@/lib/utils';

/** "+1 hr" / "−2 hr" from the company's clock; empty when both read the same. */
function offsetFromCompany(zone: string, companyZone: string, at: number): string {
  const diffHours = Math.round((getTimezoneOffset(zone, at) - getTimezoneOffset(companyZone, at)) / 3_600_000);
  if (diffHours === 0) return '';
  return `${diffHours > 0 ? '+' : '−'}${Math.abs(diffHours)} hr`;
}

/**
 * The live local time in a zone, as plain text that sits in a line of other text ("12:29 PM").
 * Empty on the server, filled in once the page is in the browser.
 */
export function LiveTime({ timezone, className }: { timezone?: string; className?: string }) {
  const companyZone = useCompanyTimezone();
  const now = useNow();
  if (now === null) return null;
  return (
    <time className={cn('tabular-nums', className)}>{formatInTimeZone(now, timezone ?? companyZone, 'h:mm a')}</time>
  );
}

/**
 * A branch's local time for the branch menu: the time, and under it the zone, with the gap from the
 * company's clock when the branch is in another zone ("CT · −1 hr").
 */
export function BranchTime({ timezone }: { timezone: string }) {
  const companyZone = useCompanyTimezone();
  const now = useNow();
  if (now === null) return null;
  const offset = offsetFromCompany(timezone, companyZone, now);
  const otherDay = formatInTimeZone(now, timezone, 'yyyy-MM-dd') !== formatInTimeZone(now, companyZone, 'yyyy-MM-dd');
  return (
    <span className="flex shrink-0 flex-col items-end leading-tight">
      <time className="text-xs font-semibold tabular-nums text-slate-700">
        {formatInTimeZone(now, timezone, 'h:mm a')}
        {otherDay && <span className="ml-1 font-medium text-slate-400">{formatInTimeZone(now, timezone, 'EEE')}</span>}
      </time>
      <span className={cn('text-[10.5px]', offset ? 'font-medium text-orange-600' : 'text-slate-400')}>
        {timezoneShort(timezone)}
        {offset && ` · ${offset}`}
      </span>
    </span>
  );
}
