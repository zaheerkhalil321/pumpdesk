'use client';

import { useSyncExternalStore } from 'react';

import { boardNowIn, type BoardNow } from '@/components/schedule/live-status';

const TICK_MS = 30_000;

// One shared timer for every card on the board.
let tick = 0;
// The moment of the latest tick, so a render reads a stored time instead of the system clock.
let tickAt = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  // A fresh time on the first subscriber; React re-reads the snapshot right after subscribing.
  if (!timer) tickAt = Date.now();
  timer ??= setInterval(() => {
    tick += 1;
    tickAt = Date.now();
    listeners.forEach((l) => l());
  }, TICK_MS);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const getTick = () => tick;
// On the server there is no "now": live states appear once the page is in the browser.
const getServerTick = () => -1;
const getTickAt = () => tickAt;
const getServerTickAt = () => 0;

/** The current moment (ms), updated every 30 seconds on the shared timer. Null while rendering on the server. */
export function useNow(): number | null {
  const at = useSyncExternalStore(subscribe, getTickAt, getServerTickAt);
  return at > 0 ? at : null;
}

/** The company's date and hour, updated every 30 seconds. Null while rendering on the server. */
export function useBoardClock(timezone: string): BoardNow | null {
  const current = useSyncExternalStore(subscribe, getTick, getServerTick);
  if (current < 0) return null;
  return boardNowIn(timezone);
}
