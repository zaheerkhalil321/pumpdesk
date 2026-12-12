import { describe, expect, it } from 'vitest';

import { findNextJob, findPreviousJob, type PumpJob } from '@/features/orders/travel';

const job = (id: string, start: string, over: Partial<PumpJob> = {}): PumpJob => ({
  id,
  pumpId: 'p1',
  serviceDate: '2026-12-12',
  scheduledStart: start,
  siteLabel: `Site ${id}`,
  bookingStatus: 'confirmed',
  ...over,
});

const slot = { pumpId: 'p1', serviceDate: '2026-12-12', scheduledStart: '2026-12-12T15:00:00Z' };

describe('findPreviousJob', () => {
  it('picks the latest job that starts earlier', () => {
    const jobs = [job('a', '2026-12-12T12:00:00Z'), job('b', '2026-12-12T13:30:00Z'), job('c', '2026-12-12T17:00:00Z')];
    expect(findPreviousJob(jobs, slot)?.id).toBe('b');
  });

  it('is null when it is the first job of the day on the pump', () => {
    expect(findPreviousJob([job('c', '2026-12-12T17:00:00Z')], slot)).toBeNull();
  });

  it('looks at the same pump only', () => {
    expect(findPreviousJob([job('a', '2026-12-12T12:00:00Z', { pumpId: 'p2' })], slot)).toBeNull();
    expect(findPreviousJob([job('a', '2026-12-12T12:00:00Z', { pumpId: null })], slot)).toBeNull();
  });

  it('looks at the same day only', () => {
    expect(findPreviousJob([job('a', '2026-12-11T12:00:00Z', { serviceDate: '2026-12-11' })], slot)).toBeNull();
  });

  it('ignores cancelled and deleted jobs', () => {
    const jobs = [
      job('a', '2026-12-12T12:00:00Z'),
      job('b', '2026-12-12T13:30:00Z', { bookingStatus: 'cancelled' }),
      job('c', '2026-12-12T14:00:00Z', { deletedAt: '2026-12-10T00:00:00Z' }),
    ];
    expect(findPreviousJob(jobs, slot)?.id).toBe('a');
  });

  it('ignores the job being saved', () => {
    const jobs = [job('a', '2026-12-12T12:00:00Z'), job('self', '2026-12-12T14:00:00Z')];
    expect(findPreviousJob(jobs, { ...slot, ignoreId: 'self' })?.id).toBe('a');
  });

  it('needs an earlier start: the same start is not before', () => {
    expect(findPreviousJob([job('a', '2026-12-12T15:00:00Z')], slot)).toBeNull();
  });

  it('compares instants, not text', () => {
    expect(findPreviousJob([job('a', '2026-12-12T09:00:00-05:00')], slot)?.id).toBe('a');
  });
});

describe('findNextJob', () => {
  it('picks the earliest job that starts later', () => {
    const jobs = [job('a', '2026-12-12T12:00:00Z'), job('b', '2026-12-12T18:00:00Z'), job('c', '2026-12-12T16:00:00Z')];
    expect(findNextJob(jobs, slot)?.id).toBe('c');
  });

  it('is null when nothing follows, and skips cancelled jobs and other pumps', () => {
    const jobs = [
      job('a', '2026-12-12T16:00:00Z', { bookingStatus: 'cancelled' }),
      job('b', '2026-12-12T17:00:00Z', { pumpId: 'p2' }),
    ];
    expect(findNextJob(jobs, slot)).toBeNull();
  });
});
