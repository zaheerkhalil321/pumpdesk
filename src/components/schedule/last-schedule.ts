'use client';

import { useEffect, type ComponentProps } from 'react';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ScheduleDays } from '@/components/schedule/schedule-days';

type ScheduleData = ComponentProps<typeof ScheduleDays>;

/** One board per branch: "all" or a branch's id, as in the address. */
const keyOf = (branchId: string) => ['schedule', branchId] as const;

/** Keeps what the server last sent for this branch's board. */
export function useKeepSchedule(data: ScheduleData) {
  const client = useQueryClient();
  useEffect(() => {
    client.setQueryData(keyOf(data.selectedBranchId ?? 'all'), data);
  }, [client, data]);
}

/** The board this branch showed last, or undefined when it was not opened in this tab lately. */
export function useLastSchedule(branchId: string): ScheduleData | undefined {
  // The page itself brings the new data, so nothing is fetched here.
  return useQuery<ScheduleData>({ queryKey: keyOf(branchId), queryFn: skipToken, structuralSharing: false }).data;
}
