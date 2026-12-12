import { formatInTimeZone } from 'date-fns-tz';

/** The longest the site part of the text gets. The link is never cut. */
export const OPERATOR_SITE_MAX = 60;

export interface OperatorDispatchData {
  companyName: string;
  jobNumber: string;
  /** The order's own timezone: every time in the text is shown in it. */
  timezone: string;
  scheduledStart: string;
  /** When the pump must be on site (pour time less set-up). Null or empty when the order has none. */
  arriveBy?: string | null;
  /** When to leave the shop or yard: on-site time less the drive. Null when driving straight from the job before. */
  leaveBy?: string | null;
  jobName?: string | null;
  siteLabel: string;
  /** The link that opens the job in the phone app, already complete. */
  link: string;
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * When the operator should leave the shop (or their own yard) to be on site in time: the on-site time less
 * the drive. Null when there is no on-site time or drive, or when the crew drives straight from the job
 * before on the same pump (then the shop time means nothing).
 */
export function leaveByTime(arriveBy: string | null | undefined, travelMinutes: number | null | undefined, linkedToPrevious: boolean): string | null {
  if (!arriveBy || linkedToPrevious || !travelMinutes || travelMinutes <= 0) return null;
  const at = new Date(arriveBy).getTime();
  if (Number.isNaN(at)) return null;
  return new Date(at - travelMinutes * 60_000).toISOString();
}

/** The public page that opens a job in the phone app: <base>/c/op/<jobId>. */
export function operatorJobUrl(base: string, jobId: string): string {
  return `${base.replace(/\/+$/, '')}/c/op/${jobId}`;
}

/**
 * The text an operator gets when a job is dispatched to them, with a link that opens the job in the phone
 * app so they can acknowledge it. The site is the job name when there is one, else the address, clipped.
 */
export function operatorDispatchText(data: OperatorDispatchData): string {
  const day = formatInTimeZone(data.scheduledStart, data.timezone, 'EEE, MMM d');
  const pour = formatInTimeZone(data.scheduledStart, data.timezone, 'h:mm a');
  const site = clip((data.jobName?.trim() || data.siteLabel).trim(), OPERATOR_SITE_MAX);
  const at = (iso: string) => formatInTimeZone(iso, data.timezone, 'h:mm a');
  let times = `Pour at ${pour}`;
  if (data.arriveBy) {
    times = `On site by ${at(data.arriveBy)}, pour at ${pour}`;
    if (data.leaveBy) times = `Leave by ${at(data.leaveBy)}, on site by ${at(data.arriveBy)}, pour at ${pour}`;
  }
  return `${data.companyName}: new job ${data.jobNumber} on ${day}. ${times}, ${site}. Open it to acknowledge: ${data.link}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for a job id that may be put in a link. Anything else gets the page without a button. */
export function isJobId(value: string): boolean {
  return UUID.test(value);
}

/** The link that opens a job inside the phone app (the app's own scheme). */
export function operatorAppUrl(jobId: string): string {
  return `pumpdesk://job/${jobId}`;
}
