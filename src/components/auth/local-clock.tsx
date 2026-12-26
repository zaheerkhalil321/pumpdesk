'use client';

import { useNow } from '@/hooks/use-now';
import { clockText } from '@/lib/date';
import { cn } from '@/lib/utils';

/** The viewer's local time, e.g. "Thu 6:42 AM EST". Renders empty on the server. */
export function LocalClock({ className }: { className?: string }) {
  const now = useNow();
  // Nobody is signed in on these screens yet, so no company or branch is known: the viewer's own zone is used.
  const time = now === null ? '' : clockText(new Date(now), Intl.DateTimeFormat().resolvedOptions().timeZone);

  return (
    <time className={cn('font-mono text-[11px] tabular-nums text-muted-foreground', className)}>{time}</time>
  );
}
