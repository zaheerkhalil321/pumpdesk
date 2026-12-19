import { formatInTimeZone } from 'date-fns-tz';

import type { NotificationEvent } from '@/features/notifications/events';
import type { VolumeUnit } from '@/features/company/volume';

/** Long enough for a short message, short enough to stay one or two text segments. */
export const NOTIFICATION_TEXT_MAX = 320;

export interface NotificationTextData {
  recipientName: string;
  companyName: string;
  jobNumber: string;
  timezone: string;
  scheduledStart: string;
  siteLabel: string;
  operatorName: string | null;
  operatorPhone: string | null;
  yardsPumped: number | null;
  pumpHours: number | null;
  /** The company's volume unit; yards when not given. */
  volumeUnit?: VolumeUnit;
  /** The customer's confirmation link, for the confirmation request. */
  confirmationLink?: string | null;
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

function sign(body: string, data: NotificationTextData): string {
  return `${body} - ${data.companyName}`;
}

function greeting(data: NotificationTextData): string {
  return `Hi ${data.recipientName.trim()}`;
}

/** The site address without a trailing country ("…, ME 04864, USA" → "…, ME 04864"). */
function siteWithoutCountry(label: string): string {
  return label.trim().replace(/,\s*(USA|US|United States( of America)?)\.?$/i, '');
}

/** Jessie's wording: "your concrete pump is confirmed for Thu, Dec 17 at 8:00 AM, <site>", no order number or country. */
function orderConfirmation(data: NotificationTextData): string {
  const when = `${formatInTimeZone(data.scheduledStart, data.timezone, 'EEE, MMM d')} at ${formatInTimeZone(data.scheduledStart, data.timezone, 'h:mm a')}`;
  return sign(
    `${greeting(data)}, your concrete pump is confirmed for ${when}, ${clip(siteWithoutCountry(data.siteLabel), 80)}.`,
    data,
  );
}

/**
 * Jessie's wording. The link is never cut short, and the text has no offer in it (a transactional text),
 * plus the opt-out line carriers expect.
 */
function confirmationRequest(data: NotificationTextData): string | null {
  if (!data.confirmationLink) return null;
  const day = formatInTimeZone(data.scheduledStart, data.timezone, 'EEE, MMM d');
  const time = formatInTimeZone(data.scheduledStart, data.timezone, 'h:mm a');
  const head = `${greeting(data)}, please confirm your concrete pour with ${clip(data.companyName, 60)} for ${day} at ${time}.`;
  return `${head} Review the job details and confirm here: ${data.confirmationLink} Reply STOP to opt out.`;
}

/**
 * Jessie's wording: "Rob is on the way to 24 Main St, Rockland with your pump for your pour at 8:00 AM".
 * Operator first name only, no country, no order number.
 */
function pumpEnRoute(data: NotificationTextData): string {
  const site = clip(siteWithoutCountry(data.siteLabel), 80);
  const operator = data.operatorName?.trim().split(/\s+/)[0];
  const time = formatInTimeZone(data.scheduledStart, data.timezone, 'h:mm a');
  const body = operator
    ? `${greeting(data)}, ${operator} is on the way to ${site} with your pump for your pour at ${time}.`
    : `${greeting(data)}, your pump is on the way to ${site} for your pour at ${time}.`;
  return sign(body, data);
}

/** The text for one of the automatic messages, or null for a message that is not sent yet. */
export function renderNotificationText(event: NotificationEvent, data: NotificationTextData): string | null {
  switch (event) {
    case 'order_confirmation':
      return clip(orderConfirmation(data), NOTIFICATION_TEXT_MAX);
    case 'confirmation_request':
      // Not clipped: cutting the text could cut the link.
      return confirmationRequest(data);
    case 'operator_details':
      // Not sent any more: the customer hears when the operator is on the way (pump_en_route).
      return null;
    case 'pump_en_route':
      return clip(pumpEnRoute(data), NOTIFICATION_TEXT_MAX);
    case 'work_ticket_review':
      // Not sent any more (Jessie): the customer gets no pour summary text when the ticket is submitted.
      return null;
    default:
      return null;
  }
}
