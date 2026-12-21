import {
  formatTimeInZone,
  formatDateInZone,
  formatElapsed,
  formatHoursMinutes,
  formatDayLabelInZone,
  formatWeekRange,
  startOfWeekInZone,
  isSameDayInZone,
  toPickerDate,
  fromPickerDate,
  unsetTicketTime,
  DEFAULT_TIMEZONE,
} from '../src/lib/dates';

describe('Date & Timezone Utilities', () => {
  it('formats time in America/New_York zone correctly', () => {
    // 2026-09-25 14:30 UTC is 10:30 AM EDT
    const utcString = '2026-09-25T14:30:00.000Z';
    expect(formatTimeInZone(utcString, DEFAULT_TIMEZONE)).toBe('10:30 AM');
  });

  it('formats full date in specified timezone', () => {
    const utcString = '2026-09-25T14:30:00.000Z';
    expect(formatDateInZone(utcString, DEFAULT_TIMEZONE)).toBe('Friday, September 25');
  });

  it('identifies same calendar day in specified timezone', () => {
    const morning = '2026-09-25T11:00:00.000Z'; // 7:00 AM EDT
    const evening = '2026-09-25T23:00:00.000Z'; // 7:00 PM EDT
    const nextDay = '2026-09-26T11:00:00.000Z';

    expect(isSameDayInZone(morning, evening, DEFAULT_TIMEZONE)).toBe(true);
    expect(isSameDayInZone(morning, nextDay, DEFAULT_TIMEZONE)).toBe(false);
  });

  it('shows the recorded time on the picker in the job time zone', () => {
    // 14:30 UTC is 10:30 AM EDT, whatever the phone's own time zone is
    const picker = toPickerDate('2026-09-25T14:30:00.000Z', DEFAULT_TIMEZONE);
    expect(picker.getHours()).toBe(10);
    expect(picker.getMinutes()).toBe(30);
  });

  it('saves a picked time back as the right instant in the job time zone', () => {
    const picker = toPickerDate('2026-09-25T14:30:00.000Z', DEFAULT_TIMEZONE);
    picker.setHours(11, 15, 0, 0); // operator picks 11:15 AM
    expect(fromPickerDate(picker, DEFAULT_TIMEZONE)).toBe('2026-09-25T15:15:00.000Z');
  });

  it('round-trips an unchanged time, including across daylight saving', () => {
    const winter = '2026-01-15T17:05:00.000Z';
    expect(fromPickerDate(toPickerDate(winter, 'America/Chicago'), 'America/Chicago')).toBe(winter);
    const summer = '2026-07-15T17:05:00.000Z';
    expect(fromPickerDate(toPickerDate(summer, 'America/Chicago'), 'America/Chicago')).toBe(summer);
  });

  it('formats elapsed time and never goes negative', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(65_000)).toBe('1:05');
    expect(formatElapsed(3_725_000)).toBe('1:02:05');
    expect(formatElapsed(-5000)).toBe('0:00');
  });

  it('formats worked time as hours and minutes', () => {
    expect(formatHoursMinutes(0)).toBe('0h 00m');
    expect(formatHoursMinutes(95 * 60000)).toBe('1h 35m');
  });

  it('builds Monday-start weeks by the branch clock', () => {
    const MAINE = 'America/New_York';
    const monday = startOfWeekInZone(new Date('2026-09-25T15:00:00.000Z'), MAINE); // Fri Sep 25, 2026
    expect(monday.toISOString()).toBe('2026-09-21T04:00:00.000Z');
    expect(formatWeekRange(monday, MAINE)).toBe('Sep 21–27, 2026');
    // Sunday 11 PM in Maine is still the old week, though it is Monday in London.
    const sundayNight = startOfWeekInZone(new Date('2026-12-07T04:00:00.000Z'), MAINE);
    expect(formatWeekRange(sundayNight, MAINE)).toBe('Nov 30 – Dec 6, 2026');
    expect(formatDayLabelInZone(new Date('2026-12-07T04:00:00.000Z'), MAINE)).toBe('Sun, Dec 6');
  });
});

describe('unsetTicketTime', () => {
  const pour = '2026-09-25T14:00:00.000Z'; // 10:00 AM in New York
  const at = (iso: string) => unsetTicketTime(pour, new Date(iso), 'America/New_York');
  it('is now on the day of the pour, and through the night after it', () => {
    expect(at('2026-09-25T12:00:00.000Z')).toBe('2026-09-25T12:00:00.000Z');
    expect(at('2026-09-26T05:00:00.000Z')).toBe('2026-09-26T05:00:00.000Z');
  });
  it('is the pour time when the ticket is filled in on another day', () => {
    expect(at('2026-09-27T15:00:00.000Z')).toBe(pour);
    expect(at('2026-09-24T15:00:00.000Z')).toBe(pour);
  });
});
