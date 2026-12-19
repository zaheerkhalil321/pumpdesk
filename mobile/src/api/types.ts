export type JobStep =
  | 'arrived_shop'
  | 'departed_shop'
  | 'arrived_site'
  | 'started_pumping'
  | 'finished_pumping'
  | 'departed_site';

export type TicketStatus = 'not_started' | 'draft' | 'submitted';

export type TicketPaymentMethod = 'none' | 'cash' | 'check';

export interface Operator {
  employeeId: string;
  firstName: string;
  lastName: string;
  phone: string; // E.164, "+12075550168"
  timezone: string; // IANA, e.g. "America/Chicago" (operator's branch timezone, else company HQ)
  company: {
    id: string;
    name: string; // "Midcoast Concrete Pumping"
    town: string; // "Warren, Maine"
    dispatchPhone: string; // E.164
    termsUrl: string | null;
  };
}

export interface Place {
  label: string; // "24 Oak Hill Road, Litchfield, ME"
  street: string | null; // "24 Oak Hill Road"
  town: string | null; // "Litchfield"
  lat: number | null;
  lng: number | null;
}

export type EquipmentUnit = 'ft' | 'm' | 'count';

/** One "Equipment & supplies" line dispatch put on the order, e.g. 150 ft of 4" hose. */
export interface JobEquipment {
  name: string;
  quantity: number;
  unit: EquipmentUnit;
}

export interface OperatorJob {
  id: string;
  jobNumber: string; // "ORD-1525"
  jobName: string | null; // "Oak Hill Foundation"
  customerName: string; // "Accurate Concrete"
  site: Place;
  shop: Place & { name: string }; // the operator's home yard
  timezone: string; // IANA, e.g. "America/New_York". Show every time in this zone.
  onSiteBy: string | null; // ISO instant: when the pump must be on site (pour start less set-up)
  leaveBy: string | null; // ISO instant: when to leave the shop or yard; null when coming straight from the job before
  pourStartsAt: string; // ISO instant
  pump: { unit: string; label: string } | null; // { unit: "02", label: "28m boom" }
  estimatedYards: number;
  notesForOperator: string | null; // dispatch notes shown to the operator
  powerLines: boolean; // power lines on site (missing on an older database = false)
  unfoldSide: string | null; // "Driver side"
  equipment: JobEquipment[]; // equipment & supplies for the job (missing = [])
  siteContact: { name: string; role: string | null; phone: string | null } | null;
  isCancelled: boolean;
  changedSinceSeen: boolean; // dispatch changed time or address since the operator last opened it
  acknowledgedAt: string | null;
  steps: Record<JobStep, string | null>; // ISO instant per step, null = not done
  ticketStatus: TicketStatus;
  fromPreviousJob: boolean; // the crew drives here straight from the pump's job before: no shop steps
  askForSignature: boolean; // the customer signs work tickets; false = no signature step for this customer
}

export interface TicketExtra {
  code: string; // "offsite_washout"
  label: string; // "Off-site washout"
}

export interface WorkTicketDraft {
  jobId: string;
  arrivedOnSiteAt: string | null;
  startedPourAt: string | null;
  finishedPourAt: string | null;
  departedSiteAt: string | null;
  yardsPumped: number | null;
  hose3inFt: number | null;
  hose4inFt: number | null;
  extras: string[]; // TicketExtra codes
  comments: string;
  paymentMethod: TicketPaymentMethod;
  paymentAmount: number | null;
  checkNumber: string | null;
  checkPhotoUri: string | null; // local or downloaded JPEG data URI
  checkPhotoPath: string | null; // saved storage path <companyId>/<jobId>.jpg
  signerName: string | null;
  signaturePng: string | null; // base64 PNG, taken here or downloaded; null when the download failed
  signaturePath: string | null; // saved storage path <companyId>/<jobId>.png
  signedAt: string | null;
  updatedAt: string;
}

/** One shift on the time clock. clockedOutAt is null while the operator is on the clock. */
export interface ClockEntry {
  id: string;
  clockedInAt: string; // ISO instant
  clockedOutAt: string | null;
  breakMinutes: number;
  jobId: string | null;
}

export type ApiErrorCode =
  | 'not_found'
  | 'phone_not_found'
  | 'ambiguous_phone'
  | 'bad_code'
  | 'rate_limited'
  | 'offline'
  | 'forbidden'
  | 'signed_out'
  | 'conflict'
  | 'job_cancelled'
  | 'step_out_of_order'
  | 'too_early'
  | 'ticket_locked'
  | 'invalid_ticket'
  | 'invalid_time'
  | 'overlaps_previous'
  | 'invalid_range'
  | 'unknown';

export class ApiError extends Error {
  code: ApiErrorCode;
  /** For rate_limited: seconds until the server allows another try, when it says so. */
  retryAfterSeconds: number | null;
  constructor(code: ApiErrorCode, message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.code = code;
    this.name = 'ApiError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
