import { describe, expect, it } from 'vitest';

import { renderNotificationText, NOTIFICATION_TEXT_MAX, type NotificationTextData } from '@/features/notifications/templates';
import { NOTIFICATION_EVENTS, NOTIFICATION_EVENT_INFO } from '@/features/notifications/events';

const data: NotificationTextData = {
  recipientName: 'Dave',
  companyName: 'Midcoast Concrete Pumping',
  jobNumber: 'ORD-1524',
  timezone: 'America/New_York',
  scheduledStart: '2026-11-19T12:00:00Z',
  siteLabel: '24 Main St, Rockland',
  operatorName: 'Rob Black',
  operatorPhone: '+12075550100',
  yardsPumped: 36.5,
  pumpHours: 2.2,
};

describe('notification texts', () => {
  it('writes the order confirmation in the order timezone', () => {
    expect(renderNotificationText('order_confirmation', data)).toBe(
      'Hi Dave, your concrete pump is confirmed for Thu, Nov 19 at 7:00 AM, 24 Main St, Rockland. - Midcoast Concrete Pumping',
    );
  });

  it('leaves the country off the order confirmation', () => {
    const text = renderNotificationText('order_confirmation', { ...data, siteLabel: '310 Main St, Warren, ME 04864, USA' });
    expect(text).toContain('7:00 AM, 310 Main St, Warren, ME 04864. -');
    expect(text).not.toContain('USA');
  });

  it('uses another timezone for the same moment', () => {
    expect(renderNotificationText('order_confirmation', { ...data, timezone: 'America/Chicago' })).toContain('at 6:00 AM');
  });

  it('no longer writes the operator details text', () => {
    expect(renderNotificationText('operator_details', data)).toBeNull();
  });

  it('says the operator is on the way, by first name, with the pour time', () => {
    expect(renderNotificationText('pump_en_route', data)).toBe(
      'Hi Dave, Rob is on the way to 24 Main St, Rockland with your pump for your pour at 7:00 AM. - Midcoast Concrete Pumping',
    );
  });

  it('says the pump is on the way when there is no operator name', () => {
    expect(renderNotificationText('pump_en_route', { ...data, operatorName: null })).toBe(
      'Hi Dave, your pump is on the way to 24 Main St, Rockland for your pour at 7:00 AM. - Midcoast Concrete Pumping',
    );
  });

  it('leaves the country off the site address', () => {
    const text = renderNotificationText('pump_en_route', { ...data, siteLabel: '310 Main St, Warren, ME 04864, USA' });
    expect(text).toContain('to 310 Main St, Warren, ME 04864 with');
    expect(text).not.toContain('USA');
  });

  it('no longer writes the pour summary text', () => {
    expect(renderNotificationText('work_ticket_review', data)).toBeNull();
    expect(NOTIFICATION_EVENT_INFO.work_ticket_review.defaultEnabled).toBe(false);
  });

  it('never goes over the length limit', () => {
    const long = { ...data, siteLabel: 'x'.repeat(500), companyName: 'y'.repeat(200) };
    for (const event of NOTIFICATION_EVENTS) {
      const text = renderNotificationText(event, long);
      if (text) expect(text.length).toBeLessThanOrEqual(NOTIFICATION_TEXT_MAX);
    }
  });

  it('has no text for the messages that are not sent', () => {
    expect(renderNotificationText('pre_work_authorization', data)).toBeNull();
    expect(renderNotificationText('missing_job_details', data)).toBeNull();
    // Order confirmation and pump en route, plus the confirmation request (which needs a link, so it has its own
    // test). Operator details and the work ticket review are no longer sent.
    expect(NOTIFICATION_EVENTS.filter((e) => NOTIFICATION_EVENT_INFO[e].automatic)).toHaveLength(3);
    expect(NOTIFICATION_EVENT_INFO.operator_details.defaultEnabled).toBe(false);
  });
});
