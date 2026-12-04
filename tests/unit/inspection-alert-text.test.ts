import { describe, expect, it } from 'vitest';

import { renderInspectionAlert } from '@/features/confirmations/alert-text';

const base = {
  customerName: 'Accurate Concrete',
  contactName: 'Dave Smith',
  jobNumber: 'ORD-1018',
  siteLabel: '24 Main St, Rockland, ME',
  scheduledStart: '2026-12-05T14:00:00Z',
  timezone: 'America/New_York',
};

describe('renderInspectionAlert', () => {
  it('names the customer, order, time in company time, site and contact', () => {
    expect(renderInspectionAlert(base)).toBe(
      'PumpDesk: Accurate Concrete is waiting on inspection for ORD-1018 (Sat Dec 5 at 9:00 AM, 24 Main St, Rockland, ME). ' +
        'Contact: Dave Smith. The order is now Inspection Pending.',
    );
  });

  it('leaves the contact out when there is none', () => {
    expect(renderInspectionAlert({ ...base, contactName: null })).not.toContain('Contact:');
  });

  it('stays short with long names and addresses', () => {
    const text = renderInspectionAlert({ ...base, customerName: 'A'.repeat(200), siteLabel: 'B'.repeat(300), contactName: 'C'.repeat(90) });
    expect(text.length).toBeLessThanOrEqual(320);
  });
});
