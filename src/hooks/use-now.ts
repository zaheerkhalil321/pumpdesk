'use client';

import { useSyncExternalStore } from 'react';

import { createSharedClock, type SharedClock } from '@/lib/clock';

// The app's only clocks: every time on screen reads one of these two, then shows it in its own timezone.
const minuteClock = createSharedClock(60_000);
const secondClock = createSharedClock(1_000);

// On the server there is no "now": times appear once the page is in the browser.
const getServerNow = () => 0;

function useSharedClock(clock: SharedClock): number | null {
  const at = useSyncExternalStore(clock.subscribe, clock.getNow, getServerNow);
  return at > 0 ? at : null;
}

/** The current moment (ms), updated as each minute starts. Null while rendering on the server. */
export const useNow = (): number | null => useSharedClock(minuteClock);

/** The same, updated every second. Only for a small clock that shows seconds: whoever calls it redraws each second. */
export const useNowSecond = (): number | null => useSharedClock(secondClock);
