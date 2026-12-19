import { Loader2, Route, TriangleAlert } from 'lucide-react';

import type { DriveTimeStatus } from '@/components/orders/use-drive-time';
import { formatDuration } from '@/features/orders/duration';

/** The drive into the job, in a box that stands out. Only ever Google's own answer: no answer says so. */
export function DriveTimeCallout({ drive, previousOrder }: { drive: DriveTimeStatus; previousOrder: string }) {
  if (drive.state === 'idle') return null;

  if (drive.state === 'failed') {
    return (
      <p role="status" className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
        <TriangleAlert className="mt-px h-4 w-4 shrink-0" />
        Google has no drive time for this trip. Check the job site address.
      </p>
    );
  }

  const from = drive.state !== 'ready' ? '' : drive.from === 'job' ? previousOrder : (drive.yardName ?? 'the branch');
  return (
    <div role="status" className="mt-2 flex items-center gap-2.5 rounded-lg border border-brand/30 bg-brand-light px-3 py-2">
      <Route className="h-4 w-4 shrink-0 text-brand" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-slate-900">Drive time</p>
        <p className="truncate text-[11px] text-slate-600">
          {drive.state === 'loading' ? 'Asking Google...' : `From ${from} · Google, with traffic`}
        </p>
      </div>
      {drive.state === 'loading' ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />
      ) : (
        <span className="shrink-0 text-lg font-bold tabular-nums text-brand">{formatDuration(drive.minutes)}</span>
      )}
    </div>
  );
}
