/** Everything the public confirmation page shows, already formatted in the order's own time zone. */
export interface ConfirmationDetails {
  companyName: string;
  companyPhone: string | null;
  logoUrl: string | null;
  termsUrl: string | null;
  firstName: string | null;
  jobNumber: string;
  /** The job's own name, e.g. "Eastern Road in Warren", when dispatch gave one. */
  jobName: string | null;
  /** The concrete supplier, when known. */
  supplier: string | null;
  /** The site's map point, for the map on the page. */
  latitude: number | null;
  longitude: number | null;
  /** "Friday, December 5" */
  dayLabel: string;
  /** "8:00 AM" */
  pourTime: string;
  /** "Saturday, December 5 at 8:00 AM" */
  whenLabel: string;
  /** "7:30 AM", or null when not set */
  arriveBy: string | null;
  siteLabel: string;
  pourType: string | null;
  /** "80 yards", or null when not set */
  volume: string | null;
  pumpSize: string | null;
  /** The order's time zone, so every time on the page reads the same on the server and the phone. */
  timezone: string;
  /** Dispatch already confirmed it by hand. */
  confirmedByDispatch: boolean;
}

export type ConfirmationAnswer = 'confirmed' | 'inspection';

export type ConfirmationPageState =
  | { state: 'active'; details: ConfirmationDetails }
  | { state: 'answered'; details: ConfirmationDetails; answer: ConfirmationAnswer; answeredAt: string }
  | { state: 'expired' | 'closed'; companyName: string; companyPhone: string | null; logoUrl: string | null }
  | { state: 'invalid' }
  | { state: 'busy' };

/** What the buttons get back. */
export type ConfirmationActionResult =
  | { ok: true; answer: ConfirmationAnswer; answeredAt: string }
  | { ok: false; reason: 'already_confirmed' | 'closed' | 'expired' | 'invalid' | 'busy' | 'terms' | 'error' };
