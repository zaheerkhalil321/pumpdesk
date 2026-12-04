import { CheckCircle2, ClipboardCheck, Info } from 'lucide-react';

import { cn } from '@/lib/utils';

export type ConfirmBadgeTone = 'required' | 'confirmed' | 'inspection';

const STYLES: Record<ConfirmBadgeTone, { label: string; className: string; Icon: typeof Info }> = {
  required: { label: 'Confirmation required', className: 'bg-orange-50 text-orange-700 ring-orange-200', Icon: Info },
  confirmed: { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200', Icon: CheckCircle2 },
  inspection: {
    label: 'Waiting on inspection',
    className: 'bg-amber-50 text-amber-800 ring-amber-200',
    Icon: ClipboardCheck,
  },
};

/** The order's state at the top of the card. */
export function ConfirmStatusBadge({ tone }: { tone: ConfirmBadgeTone }) {
  const { label, className, Icon } = STYLES[tone];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset', className)}>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}
