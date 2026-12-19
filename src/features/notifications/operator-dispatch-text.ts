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

/** "310 Main St, Warren, ME 04864, USA" without the country: every job is in the US. */
function withoutCountry(address: string): string {
  return address.replace(/,\s*(USA|US|United States(?: of America)?)\s*$/i, '').trim();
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

/**
 * The link in the operator's text: <base>/job/<jobId>. iPhones open it straight in the app (the site's
 * apple-app-site-association lists /job/*); without the app it is a page with an Open button.
 * Texts sent before used /c/op/<jobId>, which still works as a page.
 */
export function operatorJobUrl(base: string, jobId: string): string {
  return `${base.replace(/\/+$/, '')}/job/${jobId}`;
}

/**
 * The text an operator gets when a job is dispatched to them, with a link that opens the job in the phone
 * app so they can acknowledge it. The site is the job name when there is one, else the address (no country),
 * clipped. The wording is Jessie's (Dec 16): no company name or order number.
 */
export function operatorDispatchText(data: OperatorDispatchData): string {
  const day = formatInTimeZone(data.scheduledStart, data.timezone, 'EEE, MMM d');
  const pour = formatInTimeZone(data.scheduledStart, data.timezone, 'h:mm a');
  const site = clip(withoutCountry((data.jobName?.trim() || data.siteLabel).trim()), OPERATOR_SITE_MAX);
  const at = (iso: string) => formatInTimeZone(iso, data.timezone, 'h:mm a');
  let times = `Pour at ${pour}`;
  if (data.arriveBy) {
    times = `On site by ${at(data.arriveBy)}, pour at ${pour}`;
    if (data.leaveBy) times = `Leave by ${at(data.leaveBy)}, on site by ${at(data.arriveBy)}, pour at ${pour}`;
  }
  return `You've been assigned a job on ${day}. ${times}, ${site}. Please acknowledge: ${data.link}`;
}

/** What an operator's "Order changed" or "cancelled" text needs. */
export interface OperatorChangeData {
  timezone: string;
  scheduledStart: string;
  link: string;
}

/** Sent when a job the operator already has changes, so they check the app (Jessie, Dec 16). */
export function operatorChangedText(data: OperatorChangeData): string {
  const day = formatInTimeZone(data.scheduledStart, data.timezone, 'EEE, MMM d');
  return `Your job on ${day} has changed. Please check the app for the latest details: ${data.link}`;
}

/** Sent when a job the operator already has is cancelled. */
export function operatorCancelledText(data: OperatorChangeData): string {
  const day = formatInTimeZone(data.scheduledStart, data.timezone, 'EEE, MMM d');
  return `Your job on ${day} has been cancelled. Please check the app: ${data.link}`;
}

/** Why a job is no longer an operator's: somebody else has it, nobody does, or the order was deleted. */
export type TakenOffReason = 'new_operator' | 'unassigned' | 'deleted';

const TAKEN_OFF_WORDS: Record<TakenOffReason, string> = {
  new_operator: 'has been given to another operator',
  unassigned: 'is no longer assigned to you',
  deleted: 'has been cancelled',
};

/**
 * Sent to an operator who already had the job when it is taken off them. The pour time says which job it
 * was, since they may have another that day; there is no link, because the job is no longer theirs to open.
 */
export function operatorTakenOffText(data: Omit<OperatorChangeData, 'link'>, reason: TakenOffReason): string {
  const day = formatInTimeZone(data.scheduledStart, data.timezone, 'EEE, MMM d');
  const pour = formatInTimeZone(data.scheduledStart, data.timezone, 'h:mm a');
  return `Your job on ${day} (pour at ${pour}) ${TAKEN_OFF_WORDS[reason]}. You don't need to go. Please check the app.`;
}

/** The parts of a job the operator sees in the app. A change to any of them gets an "Order changed" text. */
export interface OperatorJobSnapshot {
  pumpId: string | null;
  scheduledStart: string;
  arriveBy: string | null;
  siteLabel: string;
  estimatedYards: number;
  siteInstructions: string | null;
  linesOnSite: boolean;
  pourType: string | null;
  pipeFittingSize: string | null;
  minPumpSize: string | null;
  maxPumpSize: string | null;
  unfoldSide: string | null;
  supplierName: string | null;
  /** The extras list as saved (hose, pipe...), compared as JSON. */
  extraItems: unknown;
}

const sameTime = (a: string | null, b: string | null) =>
  a === b || (a !== null && b !== null && new Date(a).getTime() === new Date(b).getTime());

/** True when something the operator sees changed between two reads of the job. */
export function operatorJobChanged(before: OperatorJobSnapshot, after: OperatorJobSnapshot): boolean {
  return (
    before.pumpId !== after.pumpId ||
    !sameTime(before.scheduledStart, after.scheduledStart) ||
    !sameTime(before.arriveBy, after.arriveBy) ||
    before.siteLabel.trim() !== after.siteLabel.trim() ||
    Number(before.estimatedYards) !== Number(after.estimatedYards) ||
    (before.siteInstructions ?? '') !== (after.siteInstructions ?? '') ||
    before.linesOnSite !== after.linesOnSite ||
    (before.pourType ?? '') !== (after.pourType ?? '') ||
    (before.pipeFittingSize ?? '') !== (after.pipeFittingSize ?? '') ||
    (before.minPumpSize ?? '') !== (after.minPumpSize ?? '') ||
    (before.maxPumpSize ?? '') !== (after.maxPumpSize ?? '') ||
    (before.unfoldSide ?? '') !== (after.unfoldSide ?? '') ||
    (before.supplierName ?? '') !== (after.supplierName ?? '') ||
    JSON.stringify(before.extraItems ?? []) !== JSON.stringify(after.extraItems ?? [])
  );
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
