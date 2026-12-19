import { describe, expect, it } from 'vitest';

import {
  operatorCancelledText,
  operatorChangedText,
  operatorJobChanged,
  type OperatorJobSnapshot,
  isJobId,
  leaveByTime,
  OPERATOR_SITE_MAX,
  operatorAppUrl,
  operatorDispatchText,
  operatorJobUrl,
  operatorTakenOffText,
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
      `You've been assigned a job on Sat, Dec 12. On site by 8:30 AM, pour at 9:00 AM, Main Street Garage. Please acknowledge: https://pumpdesk-xi.vercel.app/job/${JOB}`,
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

  it('leaves out the order number and the country', () => {
    const text = operatorDispatchText({ ...data, jobName: null, siteLabel: '310 Main St, Warren, ME 04864, USA' });
    expect(text).toContain('pour at 9:00 AM, 310 Main St, Warren, ME 04864. Please acknowledge:');
    expect(text).not.toContain('ORD-1023');
    expect(text).not.toMatch(/USA/);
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
    expect(operatorJobUrl('https://example.com/', JOB)).toBe(`https://example.com/job/${JOB}`);
    expect(operatorAppUrl(JOB)).toBe(`pumpdesk://job/${JOB}`);
  });

  it('accepts only a real job id in the link', () => {
    expect(isJobId(JOB)).toBe(true);
    expect(isJobId('not-an-id')).toBe(false);
    expect(isJobId(`${JOB}/../x`)).toBe(false);
    expect(isJobId('')).toBe(false);
  });
});

describe('operator change and cancel texts', () => {
  const change = { timezone: 'America/New_York', scheduledStart: '2026-12-12T14:00:00Z', link: 'https://x.test/job/1' };

  it('asks the operator to check the app when a job changes', () => {
    expect(operatorChangedText(change)).toBe(
      'Your job on Sat, Dec 12 has changed. Please check the app for the latest details: https://x.test/job/1',
    );
  });

  it('tells the operator when a job is cancelled', () => {
    expect(operatorCancelledText(change)).toBe('Your job on Sat, Dec 12 has been cancelled. Please check the app: https://x.test/job/1');
  });

  it('tells the operator a job was taken off them, with the pour time so they know which one', () => {
    expect(operatorTakenOffText(change, 'new_operator')).toBe(
      "Your job on Sat, Dec 12 (pour at 9:00 AM) has been given to another operator. You don't need to go. Please check the app.",
    );
    expect(operatorTakenOffText(change, 'unassigned')).toBe(
      "Your job on Sat, Dec 12 (pour at 9:00 AM) is no longer assigned to you. You don't need to go. Please check the app.",
    );
    expect(operatorTakenOffText(change, 'deleted')).toBe(
      "Your job on Sat, Dec 12 (pour at 9:00 AM) has been cancelled. You don't need to go. Please check the app.",
    );
  });
});

describe('operatorJobChanged', () => {
  const job: OperatorJobSnapshot = {
    pumpId: 'p1',
    scheduledStart: '2026-12-12T14:00:00Z',
    arriveBy: '2026-12-12T13:30:00Z',
    siteLabel: '310 Main St, Warren, ME',
    estimatedYards: 20,
    siteInstructions: null,
    linesOnSite: false,
    pourType: 'Slab',
    pipeFittingSize: null,
    minPumpSize: null,
    maxPumpSize: null,
    unfoldSide: null,
    supplierName: 'Dragon',
    extraItems: [],
  };

  it('is false when nothing the operator sees changed, even if times are written differently', () => {
    expect(operatorJobChanged(job, { ...job, scheduledStart: '2026-12-12T14:00:00.000+00:00', siteInstructions: '' })).toBe(false);
  });

  it('is true for a new time, place, pump, yards, notes or extras', () => {
    expect(operatorJobChanged(job, { ...job, scheduledStart: '2026-12-12T15:00:00Z' })).toBe(true);
    expect(operatorJobChanged(job, { ...job, siteLabel: '12 Elm St, Camden, ME' })).toBe(true);
    expect(operatorJobChanged(job, { ...job, pumpId: 'p2' })).toBe(true);
    expect(operatorJobChanged(job, { ...job, estimatedYards: 2 })).toBe(true);
    expect(operatorJobChanged(job, { ...job, siteInstructions: 'Gate code 1234' })).toBe(true);
    expect(operatorJobChanged(job, { ...job, extraItems: [{ name: 'Hose', quantity: 50 }] })).toBe(true);
  });
});
