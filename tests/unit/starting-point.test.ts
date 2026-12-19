import { describe, expect, it } from 'vitest';

import { linkablePreviousBlock, previousBlock, resolveStartingPoint } from '@/features/orders/travel';

describe('resolveStartingPoint', () => {
  it('has nothing to ask when no job comes before', () => {
    expect(resolveStartingPoint({ previousId: null, answer: null, saved: { linkedToPrevious: true } })).toBeNull();
  });

  it('waits for an answer on a new second job', () => {
    expect(resolveStartingPoint({ previousId: 'a', answer: null, saved: null })).toBeNull();
  });

  it('uses the answer given for the job before it', () => {
    expect(resolveStartingPoint({ previousId: 'a', answer: { previousId: 'a', value: 'previous' }, saved: null })).toBe('previous');
    expect(resolveStartingPoint({ previousId: 'a', answer: { previousId: 'a', value: 'yard' }, saved: { linkedToPrevious: true } })).toBe('yard');
  });

  it('asks again when a different job comes before', () => {
    expect(resolveStartingPoint({ previousId: 'b', answer: { previousId: 'a', value: 'previous' }, saved: null })).toBeNull();
  });

  it('starts an edit from what was saved', () => {
    expect(resolveStartingPoint({ previousId: 'a', answer: null, saved: { linkedToPrevious: true } })).toBe('previous');
    expect(resolveStartingPoint({ previousId: 'a', answer: null, saved: { linkedToPrevious: false } })).toBe('yard');
  });
});

describe('previousBlock', () => {
  it('leaves out a job that starts at the same time', () => {
    expect(previousBlock([{ id: 'a', pumpId: 'p1', startHour: 7 }], 'p1', 7)).toBeNull();
  });
});

describe('linkablePreviousBlock', () => {
  // A 2-hour job from 8 to 10.
  const blocks = [{ id: 'a', pumpId: 'p1', startHour: 8, durationHours: 2 }];

  it('offers the job before when it ends within two hours', () => {
    expect(linkablePreviousBlock(blocks, 'p1', 11)?.id).toBe('a');
    expect(linkablePreviousBlock(blocks, 'p1', 12)?.id).toBe('a');
  });

  it('leaves out a job that ends more than two hours earlier', () => {
    expect(linkablePreviousBlock(blocks, 'p1', 12.25)).toBeNull();
  });

  it("leaves out last night's overnight job for a late job the next evening", () => {
    // The after-midnight part of an overnight job ends at 2 AM; the next job starts at 10:30 PM.
    const carriedOver = [{ id: 'night', pumpId: 'p1', startHour: 0, durationHours: 2 }];
    expect(linkablePreviousBlock(carriedOver, 'p1', 22.5)).toBeNull();
  });
});
