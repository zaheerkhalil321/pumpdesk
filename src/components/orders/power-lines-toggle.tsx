'use client';

import { Zap } from 'lucide-react';

import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

interface PowerLinesToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
}

/** "Power lines on site": shown in bold red because it is a safety warning for the crew. */
export function PowerLinesToggle({ checked, onCheckedChange, className }: PowerLinesToggleProps) {
  return (
    // inline-flex: only the switch and its words are clickable, not the empty rest of the row.
    <label className={cn('inline-flex w-fit items-center gap-2.5 cursor-pointer select-none', className)}>
      <Switch aria-label="Power lines on site" tone="danger" checked={checked} onCheckedChange={onCheckedChange} />
      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600">
        <Zap className="h-3.5 w-3.5 shrink-0" />
        Power lines on site
      </span>
    </label>
  );
}
