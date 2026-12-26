import { describe, expect, it } from 'vitest';

import { clockText, isIsoDay } from '@/lib/date';

describe('clockText', () => {
  const winter = new Date('2026-12-19T12:17:00Z');

  it('shows the time in the given zone, with that zone’s name', () => {
    expect(clockText(winter, 'America/New_York')).toBe('Sat 7:17 AM EST');
    expect(clockText(winter, 'America/Chicago')).toBe('Sat 6:17 AM CST');
  });

  it('follows daylight saving', () => {
    expect(clockText(new Date('2026-07-01T12:17:00Z'), 'America/New_York')).toBe('Wed 8:17 AM EDT');
  });

  it('works for a zone outside the US', () => {
    expect(clockText(winter, 'Asia/Karachi')).toBe('Sat 5:17 PM GMT+5');
  });
});

describe('isIsoDay', () => {
  it('accepts real days, leap days included', () => {
    expect(['2026-12-26', '2028-02-29', '2000-01-01', '2099-12-31'].every(isIsoDay)).toBe(true);
  });

  it('refuses days that do not exist and years no job is in', () => {
    const bad = ['2026-02-31', '2026-13-45', '2027-02-29', '0000-00-00', '9999-12-31', '2026-1-5', '', 'today'];
    expect(bad.filter(isIsoDay)).toEqual([]);
  });
});
