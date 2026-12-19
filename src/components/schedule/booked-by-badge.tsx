import { Building2 } from 'lucide-react';

import { cn } from '@/lib/utils';

interface BookedByBadgeProps {
  /** The branch the job is for, when it is not the truck's own. Nothing shows without it. */
  branch: string | undefined;
  /** On the timeline: grows with the card, from the icon alone to the full words. */
  fitCard?: boolean;
  className?: string;
}

/** "Booked by Bangor": this truck is busy with another branch's job. */
export function BookedByBadge({ branch, fitCard = false, className }: BookedByBadgeProps) {
  if (!branch) return null;
  const label = `Booked by ${branch}`;
  return (
    <span
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex min-w-0 items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold leading-tight text-slate-700',
        fitCard && 'shrink-0 px-1 py-0.2 shadow-2xs',
        className,
      )}
    >
      <Building2 className="h-3 w-3 shrink-0 text-slate-500" aria-hidden="true" />
      {fitCard ? (
        <>
          <span className="hidden truncate @min-[200px]:inline @min-[280px]:hidden">{branch}</span>
          <span className="hidden truncate @min-[280px]:inline">{label}</span>
        </>
      ) : (
        <span className="truncate">{label}</span>
      )}
    </span>
  );
}
