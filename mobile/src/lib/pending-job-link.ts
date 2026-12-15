/**
 * Holds a deep-linked job ID across the sign-in flow when a signed-out operator taps
 * an SMS link (`https://pumpdesk-xi.vercel.app/job/<jobId>` or `pumpdesk://job/<jobId>`).
 */
let pendingJobId: string | null = null;

export function setPendingJobId(jobId: string): void {
  pendingJobId = jobId;
}

export function consumePendingJobId(): string | null {
  const id = pendingJobId;
  pendingJobId = null;
  return id;
}

export function clearPendingJobId(): void {
  pendingJobId = null;
}
