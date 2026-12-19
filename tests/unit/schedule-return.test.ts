import { describe, expect, it } from 'vitest';

import { readScheduleReturn, scheduleHref, scheduleReturnParams } from '@/lib/schedule-return';

const roundTrip = (board: Parameters<typeof scheduleReturnParams>[0]) =>
  readScheduleReturn(new URLSearchParams(scheduleReturnParams(board)));

describe('the way back to the schedule', () => {
  it('keeps the day, branch and view of the board', () => {
    const board = { date: '2026-12-19', branch: 'b1', view: 'week' };
    expect(roundTrip(board)).toEqual(board);
    expect(scheduleHref(board)).toBe('/schedule?date=2026-12-19&view=week&branch=b1');
  });

  it('is not changed by the order form having its own date and branch', () => {
    const params = new URLSearchParams({ date: '2026-12-25', branch: 'b2', ...scheduleReturnParams({ date: '2026-12-19' }) });
    expect(readScheduleReturn(params)).toEqual({ date: '2026-12-19' });
  });

  it('ignores links that did not come from a board, and bad values', () => {
    expect(readScheduleReturn(new URLSearchParams('date=2026-12-19'))).toBeNull();
    expect(readScheduleReturn(new URLSearchParams('boardDate=today'))).toBeNull();
    expect(readScheduleReturn(new URLSearchParams('boardDate=2026-12-19&boardView=x'))).toEqual({ date: '2026-12-19' });
  });
});
