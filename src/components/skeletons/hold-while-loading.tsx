'use client';

import { useHoldLiveUpdates } from '@/components/providers/live-updates';

/**
 * Keeps live updates waiting while a loading screen shows. A refresh starts the page's load over, so on a busy
 * day, with a change every few seconds, the page would never open.
 */
export function HoldWhileLoading() {
  useHoldLiveUpdates();
  return null;
}
