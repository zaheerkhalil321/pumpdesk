'use client';

import { useSyncExternalStore } from 'react';

import { clockText } from '@/lib/date';
import { cn } from '@/lib/utils';

function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 15_000);
  return () => clearInterval(id);
}

// Nobody is signed in on these screens yet, so no company or branch is known: the viewer's own zone is used.
const getSnapshot = () => clockText(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
const getServerSnapshot = () => '';

/** The viewer's local time, e.g. "Thu 6:42 AM EST". Renders empty on the server. */
export function LocalClock({ className }: { className?: string }) {
  const time = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    <time className={cn('font-mono text-[11px] tabular-nums text-muted-foreground', className)}>{time}</time>
  );
}
