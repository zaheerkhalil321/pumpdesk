import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { OperatorJob } from '@/api/types';
import {
  hasSpecialInstructions,
  specialInstructionsSignature,
} from '@/features/special-instructions';

/**
 * Whether the operator ticked "I have read the special instructions" for this job. Kept in the
 * React Query cache keyed by job id, so the job card and the job screen share it. We store the
 * instructions that were read: if dispatch changes them, the tick no longer matches and resets.
 */
export function useSpecialInstructionsRead(job: OperatorJob) {
  const queryClient = useQueryClient();
  const queryKey = ['special-instructions-read', job.id];
  const required = hasSpecialInstructions(job);
  const signature = specialInstructionsSignature(job);

  const { data: readSignature } = useQuery<string | null>({
    queryKey,
    queryFn: () => null,
    initialData: null,
    staleTime: Infinity,
  });

  const checked = required && readSignature === signature;

  const setChecked = useCallback(
    (value: boolean) => {
      queryClient.setQueryData<string | null>(
        ['special-instructions-read', job.id],
        value ? signature : null
      );
    },
    [queryClient, job.id, signature]
  );

  const acknowledged = !!job.acknowledgedAt;
  return {
    required,
    /** Ticked (or already acknowledged, when the box shows ticked and read-only). */
    checked: required && (checked || acknowledged),
    setChecked,
    /** The Acknowledge button may be pressed. */
    canAcknowledge: !required || checked,
    locked: acknowledged,
  };
}
