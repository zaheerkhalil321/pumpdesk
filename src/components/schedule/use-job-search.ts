'use client';

import { useEffect, useState } from 'react';

import { JOB_SEARCH_MAX, JOB_SEARCH_MIN, type JobSearchResult } from '@/features/orders/job-search';
import { searchJobs } from '@/features/orders/server/actions';

/** Typing pauses this long before the search runs. */
const PAUSE_MS = 300;

type Answer = { query: string; result: JobSearchResult | null };

export type JobSearchState =
  | { status: 'idle' }
  | { status: 'searching' }
  | { status: 'failed' }
  | { status: 'done'; result: JobSearchResult };

/** Looks for jobs on every day as the dispatcher types. An answer to older text is never shown. */
export function useJobSearch(text: string, enabled: boolean): JobSearchState {
  const query = text.trim().slice(0, JOB_SEARCH_MAX).trim();
  const isOn = enabled && query.length >= JOB_SEARCH_MIN;
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (!isOn) return;
    let isStale = false;
    const timer = setTimeout(async () => {
      const response = await searchJobs({ query }).catch(() => null);
      if (!isStale) setAnswer({ query, result: response?.ok ? response.data : null });
    }, PAUSE_MS);
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [query, isOn]);

  if (!isOn) return { status: 'idle' };
  if (answer?.query !== query) return { status: 'searching' };
  return answer.result ? { status: 'done', result: answer.result } : { status: 'failed' };
}
