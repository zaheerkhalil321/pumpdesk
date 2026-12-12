import { AlertCircle, CheckCircle2 } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { DispatchStatus } from '@/components/schedule/schedule-types';

const LOOK: Record<DispatchStatus, { label: string; className: string }> = {
  dispatched: { label: 'Dispatched', className: 'text-emerald-700 bg-emerald-100/70 border-emerald-200' },
  draft: { label: 'Draft', className: 'text-amber-700 bg-amber-100/70 border-amber-200' },
  unassigned: { label: 'Operator needed', className: 'text-rose-700 bg-rose-100/70 border-rose-200' },
};

/** Where a job is in dispatch, in the same colors the schedule board's job cards use. */
export function DispatchStatusBadge({ status, className }: { status: DispatchStatus; className?: string }) {
  const look = LOOK[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        look.className,
        className,
      )}
    >
      {status === 'dispatched' && <CheckCircle2 className="h-2.5 w-2.5" />}
      {status === 'unassigned' && <AlertCircle className="h-2.5 w-2.5" />}
      {status === 'draft' && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
      {look.label}
    </span>
  );
}
