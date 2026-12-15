import { useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { OperatorJob } from '@/api/types';
import {
  hasSpecialInstructions,
  specialInstructionsSignature,
} from '@/features/special-instructions';

// Ticks are saved on the phone so they survive closing the app, until the job is acknowledged.
const STORAGE_KEY = '@pumpdesk/special-instructions-read';

type ReadTicks = Record<string, string>;

async function loadTicks(): Promise<ReadTicks> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as ReadTicks) : {};
  } catch {
    return {};
  }
}

async function saveTick(jobId: string, signature: string | null): Promise<void> {
  const ticks = await loadTicks();
  if (signature) ticks[jobId] = signature;
  else delete ticks[jobId];
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(ticks)).catch(() => {});
}

/**
 * Whether the operator ticked "I have read the special instructions" for this job. Saved on the phone
 * by job id, so the job card and the job screen share it and it survives closing the app. We store
 * the instructions that were read: if dispatch changes them, the tick no longer matches and resets.
 */
export function useSpecialInstructionsRead(job: OperatorJob) {
  const queryClient = useQueryClient();
  const queryKey = ['special-instructions-read', job.id];
  const required = hasSpecialInstructions(job);
  const signature = specialInstructionsSignature(job);

  const { data: readSignature = null } = useQuery<string | null>({
    queryKey,
    queryFn: async () => (await loadTicks())[job.id] ?? null,
    staleTime: Infinity,
  });

  const checked = required && readSignature === signature;

  const setChecked = useCallback(
    (value: boolean) => {
      queryClient.setQueryData<string | null>(
        ['special-instructions-read', job.id],
        value ? signature : null
      );
      saveTick(job.id, value ? signature : null).catch(() => {});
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
