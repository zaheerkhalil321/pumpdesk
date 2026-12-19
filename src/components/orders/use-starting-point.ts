'use client';

import { useEffect, useState } from 'react';

import { getDayBlocks } from '@/features/orders/server/actions';
import { linkablePreviousBlock, resolveStartingPoint, type StartingPoint } from '@/features/orders/travel';
import type { DayBlock } from '@/features/orders/types';

interface UseStartingPointOptions {
  /** The pour's day, yyyy-MM-dd. */
  date: string;
  /** Null while no pump is chosen. */
  pumpId: string | null;
  /** Hours from midnight where the job's block starts (prep before the pour). */
  startHour: number;
  /** The order being edited, which is never its own previous job. */
  ignoreId?: string;
  /** What the order being edited already says. Left out for a new order. */
  saved?: { date: string; pumpId: string | null; linkedToPrevious: boolean } | null;
}

/**
 * Finds the job before this one on the same pump and day, when it ends at most two hours earlier, and
 * keeps the admin's answer to "does the operator come straight from it, or from the yard or branch?".
 */
export function useStartingPoint({ date, pumpId, startHour, ignoreId, saved }: UseStartingPointOptions) {
  // The pours already on pumps, fetched once per day. Null means they could not be read.
  const [days, setDays] = useState<Record<string, DayBlock[] | null>>({});
  const [answer, setAnswer] = useState<{ previousId: string; value: StartingPoint } | null>(null);

  const blocks = date ? days[date] : undefined;
  useEffect(() => {
    if (!date || blocks !== undefined) return;
    let cancelled = false;
    getDayBlocks({ date }).then((result) => {
      if (!cancelled) setDays((all) => ({ ...all, [date]: result.ok ? result.data : null }));
    });
    return () => {
      cancelled = true;
    };
  }, [date, blocks]);

  const previous = pumpId && blocks ? linkablePreviousBlock(blocks, pumpId, startHour, ignoreId) : null;
  const value = resolveStartingPoint({
    previousId: previous?.id ?? null,
    answer,
    saved: saved && saved.date === date && saved.pumpId === pumpId ? saved : null,
  });

  return {
    blocks: blocks ?? [],
    isLoading: Boolean(pumpId && date) && blocks === undefined,
    previous,
    /** Null until the admin answers. */
    value,
    choose: (next: StartingPoint) => {
      if (previous) setAnswer({ previousId: previous.id, value: next });
    },
    isLinked: value === 'previous',
    /** What to save. Undefined when the day's jobs could not be read, so a saved answer is left alone. */
    linkedToPrevious: blocks ? value === 'previous' : undefined,
  };
}
