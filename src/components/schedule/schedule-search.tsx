'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { addDays, format, parseISO } from 'date-fns';
import { ArrowRight, Loader2, Search, X } from 'lucide-react';

import { useCompanyTimezone } from '@/components/providers/timezone-provider';
import { useJobSearch } from '@/components/schedule/use-job-search';
import { Input } from '@/components/ui/input';
import type { JobMatch } from '@/features/orders/job-search';
import { ordersHref } from '@/features/orders/order-list';
import { otherZoneLabel } from '@/lib/us-timezones';
import { cn } from '@/lib/utils';

/** "Today", "Tomorrow", "Mon, Dec 7", or with the year when it is another one. */
function dayLabel(date: string, todayIso: string): string {
  if (date === todayIso) return 'Today';
  if (date === format(addDays(parseISO(todayIso), 1), 'yyyy-MM-dd')) return 'Tomorrow';
  return format(parseISO(date), date.slice(0, 4) === todayIso.slice(0, 4) ? 'EEE, MMM d' : 'MMM d, yyyy');
}

interface ScheduleSearchProps {
  value: string;
  onChange: (value: string) => void;
  /** A job was picked from the list: open its day and the job. */
  onPick: (match: JobMatch) => void;
  todayIso: string;
  /** The list pushes the content below it down instead of floating over it, for the phone's filter sheet. */
  isInline?: boolean;
}

/**
 * The schedule's search. Typing narrows the board, and a list under the box shows the matching jobs of every
 * day, coming ones first. Picking one opens it on its day.
 */
export function ScheduleSearch({ value, onChange, onPick, todayIso, isInline = false }: ScheduleSearchProps) {
  const listId = useId();
  const companyZone = useCompanyTimezone();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const search = useJobSearch(value, isOpen);
  const matches = search.status === 'done' ? search.result.matches : [];
  const isListShown = isOpen && search.status !== 'idle';

  const pick = (match: JobMatch) => {
    setIsOpen(false);
    setActive(-1);
    inputRef.current?.blur();
    onPick(match);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      // An open list closes first; the sheet this box sits in closes on the next Escape.
      if (isListShown) e.stopPropagation();
      setIsOpen(false);
      setActive(-1);
    } else if (e.key === 'ArrowDown' && !isOpen) {
      e.preventDefault();
      setIsOpen(true);
    } else if (e.key === 'ArrowDown' && matches.length > 0) {
      e.preventDefault();
      setActive((i) => (i + 1) % matches.length);
    } else if (e.key === 'ArrowUp' && matches.length > 0) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? matches.length - 1 : i - 1));
    } else if (e.key === 'Enter' && isListShown && matches.length > 0) {
      e.preventDefault();
      pick(matches[Math.max(active, 0)]);
    }
  };

  return (
    <div
      ref={rootRef}
      className="group relative"
      onBlur={(e) => {
        // Close when focus leaves the whole control, not when it moves to the list.
        if (!rootRef.current?.contains(e.relatedTarget)) setIsOpen(false);
      }}
    >
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-brand" />
        <Input
          ref={inputRef}
          value={value}
          role="combobox"
          aria-label="Search jobs on every day"
          aria-expanded={isListShown}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={isListShown && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
            setActive(-1);
          }}
          onFocus={() => setIsOpen(true)}
          // A click opens the list again after Escape, when the box still has focus.
          onClick={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search orders, customers, or job sites"
          className="h-10 rounded-lg border-slate-200 bg-slate-50/50 pr-9 pl-9.5 text-xs shadow-none transition-all outline-none placeholder:text-slate-400 focus-visible:border-brand focus-visible:bg-white sm:text-sm"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              inputRef.current?.focus();
            }}
            className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Clear search"
            title="Clear search"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {isListShown && (
        <div
          // Keep focus in the box, so the list does not close before the click lands.
          onMouseDown={(e) => e.preventDefault()}
          className={cn(
            'mt-1.5 w-full overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground',
            !isInline && 'absolute top-full left-0 z-50 min-w-md shadow-lg',
          )}
        >
          {matches.length === 0 ? (
            <p role="status" className="flex items-center gap-2 px-3.5 py-3 text-xs font-medium text-muted-foreground">
              {search.status === 'searching' && <Loader2 className="size-3.5 animate-spin" />}
              {search.status === 'searching'
                ? 'Searching every day'
                : search.status === 'failed'
                  ? 'The search did not work. Please try again.'
                  : 'No jobs found on any day'}
            </p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Jobs found" className="max-h-80 overflow-y-auto p-1">
              {matches.map((match, index) => {
                const zone = otherZoneLabel(match.timezone, companyZone);
                return (
                  <li
                    key={match.id}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    onClick={() => pick(match)}
                    onMouseEnter={() => setActive(index)}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2',
                      index === active && 'bg-brand-light',
                      match.date < todayIso && 'text-muted-foreground',
                    )}
                  >
                    <span className="w-24 shrink-0 leading-tight">
                      <span className="block text-xs font-bold">{dayLabel(match.date, todayIso)}</span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground tabular-nums">
                        {match.time}
                        {zone && ` ${zone}`}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-sm font-semibold">{match.customerName}</span>
                      <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                        {match.orderNumber}
                        {match.jobSiteName && ` · ${match.jobSiteName}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold">{match.pumpCode || 'No pump'}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {search.status === 'done' && search.result.hasMore && (
            <Link
              href={ordersHref({ tab: 'all', search: value, sort: 'desc', page: 1 })}
              className="flex items-center justify-between border-t border-border px-3.5 py-2.5 text-xs font-semibold text-brand hover:bg-muted"
            >
              See all in Orders
              <ArrowRight className="size-3.5" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
