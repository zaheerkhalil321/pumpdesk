import { describe, expect, it } from 'vitest';

import {
  isJobId,
  leaveByTime,
  OPERATOR_SITE_MAX,
  operatorAppUrl,
  operatorDispatchText,
  operatorJobUrl,
  type OperatorDispatchData,
} from '@/features/notifications/operator-dispatch-text';

const JOB = '3f2b8a52-6f0e-4d3e-9a64-0b0f5f6a1c11';

const data: OperatorDispatchData = {
  companyName: 'Midcoast Concrete Pumping',
  jobNumber: 'ORD-1023',
  timezone: 'America/New_York',
  scheduledStart: '2026-12-12T14:00:00Z',
  arriveBy: '2026-12-12T13:30:00Z',
  jobName: 'Main Street Garage',
  siteLabel: '24 Main St, Camden, ME',
  link: operatorJobUrl('https://pumpdesk-xi.vercel.app', JOB),
};

describe('operator dispatch text', () => {
  it('writes the text with on-site time, pour time and the job name', () => {
    expect(operatorDispatchText(data)).toBe(
      `Midcoast Concrete Pumping: new job ORD-1023 on Sat, Dec 12. On site by 8:30 AM, pour at 9:00 AM, Main Street Garage. Open it to acknowledge: https://pumpdesk-xi.vercel.app/c/op/${JOB}`,
    );
  });

  it('adds when to leave when the crew drives from the shop', () => {
    const leaveBy = leaveByTime(data.arriveBy, 25, false);
    expect(operatorDispatchText({ ...data, leaveBy })).toContain('Leave by 8:05 AM, on site by 8:30 AM, pour at 9:00 AM, Main Street Garage.');
  });

  it('never calls the on-site time a shop time', () => {
    expect(operatorDispatchText(data)).not.toMatch(/shop/i);
  });

  it('drops the arrive-by part when there is none', () => {
    expect(operatorDispatchText({ ...data, arriveBy: null })).toContain('on Sat, Dec 12. Pour at 9:00 AM, Main Street Garage.');
    expect(operatorDispatchText({ ...data, arriveBy: null, leaveBy: '2026-12-12T13:00:00Z' })).not.toMatch(/On site|Leave by/);
  });

  it('uses the address when there is no job name', () => {
    expect(operatorDispatchText({ ...data, jobName: '  ' })).toContain('pour at 9:00 AM, 24 Main St, Camden, ME.');
  });

  it('shows times in the order timezone', () => {
    const text = operatorDispatchText({ ...data, timezone: 'America/Chicago' });
    expect(text).toContain('On site by 7:30 AM, pour at 8:00 AM');
  });

  it('clips a long site to 60 characters but never the link', () => {
    const text = operatorDispatchText({ ...data, jobName: 'x'.repeat(200) });
    expect(text).toContain(`${'x'.repeat(OPERATOR_SITE_MAX - 1)}…`);
    expect(text).not.toContain('x'.repeat(OPERATOR_SITE_MAX + 1));
    expect(text.endsWith(data.link)).toBe(true);
  });

  it('works out when to leave', () => {
    expect(leaveByTime('2026-12-12T13:30:00Z', 25, false)).toBe('2026-12-12T13:05:00.000Z');
    expect(leaveByTime('2026-12-12T13:30:00Z', 25, true)).toBeNull(); // straight from the job before
    expect(leaveByTime('2026-12-12T13:30:00Z', 0, false)).toBeNull();
    expect(leaveByTime(null, 25, false)).toBeNull();
    expect(leaveByTime('not a date', 25, false)).toBeNull();
  });

  it('builds the links', () => {
    expect(operatorJobUrl('https://example.com/', JOB)).toBe(`https://example.com/c/op/${JOB}`);
    expect(operatorAppUrl(JOB)).toBe(`pumpdesk://job/${JOB}`);
  });

  it('accepts only a real job id in the link', () => {
    expect(isJobId(JOB)).toBe(true);
    expect(isJobId('not-an-id')).toBe(false);
    expect(isJobId(`${JOB}/../x`)).toBe(false);
    expect(isJobId('')).toBe(false);
  });
});
