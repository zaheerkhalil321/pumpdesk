import { useEffect, useState } from 'react';
import { api, OperatorJob } from '@/api';

/**
 * "Dispatch updated this job": true when dispatch changed it since the operator last opened it, and it
 * stays true for as long as this screen is open. Opening the job also tells the server it was seen, so
 * the notice is gone next time and comes back with the next change. `isFresh`: the job came from the server
 * just now. A copy saved on the phone may not know about a change yet, and marking it seen would hide it.
 */
export function useJobUpdatedNotice(job: OperatorJob | undefined, isFresh: boolean): boolean {
  const jobId = job?.id;
  const changed = !!job?.changedSinceSeen;
  const [noticedJobId, setNoticedJobId] = useState<string | null>(null);
  if (changed && jobId && noticedJobId !== jobId) setNoticedJobId(jobId);

  useEffect(() => {
    // No signal: nothing is marked, and the next opening does it.
    if (jobId && isFresh) api.markSeen(jobId).catch(() => undefined);
  }, [jobId, changed, isFresh]);

  return changed || (!!jobId && noticedJobId === jobId);
}
