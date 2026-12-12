import { describe, expect, it } from 'vitest';

import { QUARTER_COL_SPANS, QUARTER_COL_STARTS, quarterIndex, quarterSpan } from '@/components/schedule/timeline-columns';

describe('quarter-hour board columns', () => {
  it('a 6:30 PM start sits on the 6:30 column, not 6:00', () => {
    expect(quarterIndex(18.5)).toBe(74);
    expect(QUARTER_COL_STARTS[quarterIndex(18.5)]).toBe('col-start-75');
  });

  it('a 6:30-8:30 block covers two hours, ending at 8:30', () => {
    const start = quarterIndex(18.5);
    expect(quarterSpan(start, 2)).toBe(8);
    expect(start + quarterSpan(start, 2)).toBe(quarterIndex(20.5));
  });

  it('keeps 15 and 45 minute starts', () => {
    expect(quarterIndex(7.25)).toBe(29);
    expect(quarterIndex(7.75)).toBe(31);
  });

  it('stops a late card at midnight and never goes below one quarter', () => {
    expect(quarterSpan(quarterIndex(22.5), 3)).toBe(6);
    expect(quarterSpan(quarterIndex(9), 0)).toBe(1);
    expect(quarterIndex(-1)).toBe(0);
    expect(QUARTER_COL_SPANS).toHaveLength(96);
  });
});
