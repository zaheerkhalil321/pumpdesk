import { Truck } from 'lucide-react';

import { cn } from '@/lib/utils';

interface PumpIconTileProps {
  /** The pump has work on the day shown: a solid tile. An open pump gets a light one. */
  isBusy: boolean;
  className?: string;
}

/** The truck beside a pump's name. Solid when the pump is working that day, light when it is open. */
export function PumpIconTile({ isBusy, className }: PumpIconTileProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors sm:size-9 sm:rounded-lg',
        isBusy ? 'border-brand bg-brand text-white shadow-2xs' : 'border-brand/20 bg-brand-light text-brand',
        className,
      )}
    >
      <Truck className="size-[55%]" />
    </span>
  );
}
