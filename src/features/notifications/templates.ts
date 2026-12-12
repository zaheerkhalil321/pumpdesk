import { formatInTimeZone } from 'date-fns-tz';

import type { NotificationEvent } from '@/features/notifications/events';
import { formatVolume, type VolumeUnit } from '@/features/company/volume';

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

function number(value: number): string {
  return String(Math.round(value * 10) / 10);
}

function orderConfirmation(data: NotificationTextData): string {
  const when = `${formatInTimeZone(data.scheduledStart, data.timezone, 'EEE MMM d')} at ${formatInTimeZone(data.scheduledStart, data.timezone, 'h:mm a')}`;
  return sign(
    `${greeting(data)}, your concrete pump for ${data.jobNumber} is confirmed for ${when}, ${clip(data.siteLabel, 80)}.`,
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

/** "Rob Black is on the way to 24 Main St, Rockland with your pump", or just "your pump is on the way". */
function pumpEnRoute(data: NotificationTextData): string {
  const site = clip(data.siteLabel, 80);
  const operator = data.operatorName?.trim();
  const body = operator
    ? `${greeting(data)}, ${operator} is on the way to ${site} with your pump for ${data.jobNumber}.`
    : `${greeting(data)}, your pump for ${data.jobNumber} is on the way to ${site}.`;
  return sign(body, data);
}

function workTicketReview(data: NotificationTextData): string {
  const parts: string[] = [];
  if (data.yardsPumped !== null) parts.push(`${formatVolume(Number(number(data.yardsPumped)), data.volumeUnit ?? 'yards')} pumped`);
  if (data.pumpHours !== null) parts.push(`${number(data.pumpHours)} pump hours`);
  const detail = parts.length > 0 ? `: ${parts.join(', ')}` : '';
  return sign(`${greeting(data)}, the pour for ${data.jobNumber} is done${detail}. Thank you!`, data);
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
      return clip(workTicketReview(data), NOTIFICATION_TEXT_MAX);
    default:
      return null;
  }
}
