/**
 * The app's one place for timezone settings. Each branch keeps its own timezone in the database, the
 * company uses its main branch's, and an order keeps the one it was booked in. Nothing else names a zone.
 */

/** Used only when no company, branch or order timezone is known. */
export const DEFAULT_TIMEZONE = 'America/New_York';

/**
 * The timezone most of each US state keeps, as an IANA name. A few states straddle two zones
 * (e.g. Tennessee, Kentucky, Florida's panhandle); they get the zone most of their people use.
 */
const STATE_TIMEZONES: Record<string, string> = {
  CT: 'America/New_York', DE: 'America/New_York', DC: 'America/New_York', FL: 'America/New_York',
  GA: 'America/New_York', IN: 'America/Indiana/Indianapolis', KY: 'America/New_York', ME: 'America/New_York',
  MD: 'America/New_York', MA: 'America/New_York', MI: 'America/Detroit', NH: 'America/New_York',
  NJ: 'America/New_York', NY: 'America/New_York', NC: 'America/New_York', OH: 'America/New_York',
  PA: 'America/New_York', RI: 'America/New_York', SC: 'America/New_York', VT: 'America/New_York',
  VA: 'America/New_York', WV: 'America/New_York',
  AL: 'America/Chicago', AR: 'America/Chicago', IL: 'America/Chicago', IA: 'America/Chicago',
  KS: 'America/Chicago', LA: 'America/Chicago', MN: 'America/Chicago', MS: 'America/Chicago',
  MO: 'America/Chicago', NE: 'America/Chicago', ND: 'America/Chicago', OK: 'America/Chicago',
  SD: 'America/Chicago', TN: 'America/Chicago', TX: 'America/Chicago', WI: 'America/Chicago',
  AZ: 'America/Phoenix', CO: 'America/Denver', ID: 'America/Boise', MT: 'America/Denver',
  NM: 'America/Denver', UT: 'America/Denver', WY: 'America/Denver',
  CA: 'America/Los_Angeles', NV: 'America/Los_Angeles', OR: 'America/Los_Angeles', WA: 'America/Los_Angeles',
  AK: 'America/Anchorage', HI: 'Pacific/Honolulu',
};

/** The timezone for a two-letter state code, e.g. "ME" gives "America/New_York"; null when unknown. */
export function timezoneForState(state: string | null | undefined): string | null {
  if (!state) return null;
  return STATE_TIMEZONES[state.trim().toUpperCase()] ?? null;
}

/** Whether this machine knows the timezone, old and new names alike (e.g. "America/Indiana/Indianapolis"). */
export function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** What each US timezone is called on screen. */
const ZONE_LABELS: Record<string, { name: string; short: string }> = {
  'America/New_York': { name: 'Eastern Time', short: 'ET' },
  'America/Detroit': { name: 'Eastern Time', short: 'ET' },
  'America/Indiana/Indianapolis': { name: 'Eastern Time', short: 'ET' },
  'America/Chicago': { name: 'Central Time', short: 'CT' },
  'America/Denver': { name: 'Mountain Time', short: 'MT' },
  'America/Boise': { name: 'Mountain Time', short: 'MT' },
  'America/Phoenix': { name: 'Mountain Time (Arizona)', short: 'AZ' },
  'America/Los_Angeles': { name: 'Pacific Time', short: 'PT' },
  'America/Anchorage': { name: 'Alaska Time', short: 'AKT' },
  'Pacific/Honolulu': { name: 'Hawaii Time', short: 'HT' },
};

/** Select options for US branch timezones. */
export const US_TIMEZONE_OPTIONS = [
  { value: 'America/New_York', label: 'Eastern Time (ET)' },
  { value: 'America/Chicago', label: 'Central Time (CT)' },
  { value: 'America/Denver', label: 'Mountain Time (MT)' },
  { value: 'America/Phoenix', label: 'Arizona (MST)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  { value: 'America/Anchorage', label: 'Alaska Time (AKT)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii Time (HT)' },
] as const;

/** "Eastern Time" for "America/New_York"; the IANA name itself for a zone not listed. */
export function timezoneName(timezone: string): string {
  return ZONE_LABELS[timezone]?.name ?? timezone;
}

/** Short badge label, e.g. "ET" or "CT". */
export function timezoneShort(timezone: string): string {
  return ZONE_LABELS[timezone]?.short ?? timezone;
}

/**
 * The short label to show beside a time from another zone, e.g. "CT" on an Eastern board. Null when both
 * keep the same clock (New York and Detroit are both "ET"), so a label appears only where it matters.
 */
export function otherZoneLabel(timezone: string | null | undefined, baseTimezone: string): string | null {
  if (!timezone) return null;
  const label = timezoneShort(timezone);
  return label === timezoneShort(baseTimezone) ? null : label;
}
