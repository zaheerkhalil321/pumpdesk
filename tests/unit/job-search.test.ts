import { describe, expect, it } from 'vitest';

import { comingFirst } from '@/features/orders/job-search';
import { jobSearchSchema } from '@/features/orders/schemas';

const job = (id: string, day: string, time = '12:00') => ({ id, service_date: day, scheduled_start: `${day}T${time}:00Z` });
const ids = (jobs: { id: string }[]) => jobs.map((j) => j.id);

describe('comingFirst', () => {
  it('puts the next job on top, then the later ones, then the past from the latest back', () => {
    const jobs = [job('next month', '2027-01-20'), job('last week', '2026-12-19'), job('tomorrow', '2026-12-27'), job('last month', '2026-11-20')];
    expect(ids(comingFirst(jobs, '2026-12-26'))).toEqual(['tomorrow', 'next month', 'last week', 'last month']);
  });

  it('keeps all of today with the coming jobs, even a pour already started', () => {
    const jobs = [job('today late', '2026-12-26', '20:00'), job('today early', '2026-12-26', '09:00'), job('yesterday', '2026-12-25')];
    expect(ids(comingFirst(jobs, '2026-12-26'))).toEqual(['today early', 'today late', 'yesterday']);
  });
});

describe('jobSearchSchema', () => {
  it('needs two letters and trims spaces', () => {
    expect(jobSearchSchema.safeParse({ query: ' g ' }).success).toBe(false);
    expect(jobSearchSchema.parse({ query: ' granite ' })).toEqual({ query: 'granite' });
    expect(jobSearchSchema.safeParse({ query: 'x'.repeat(101) }).success).toBe(false);
  });
});
