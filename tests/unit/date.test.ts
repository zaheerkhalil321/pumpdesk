import { describe, expect, it } from 'vitest';

import { clockText } from '@/lib/date';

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
