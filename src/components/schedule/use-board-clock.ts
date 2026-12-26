'use client';

import { boardNowIn, type BoardNow } from '@/components/schedule/live-status';
import { useNow } from '@/hooks/use-now';

/** The date and hour in the board's timezone, updated every minute. Null while rendering on the server. */
export function useBoardClock(timezone: string): BoardNow | null {
  const now = useNow();
  return now === null ? null : boardNowIn(timezone, now);
}
