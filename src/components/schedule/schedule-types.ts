export type BookingStatus = "travel" | "onsite" | "washout";

export type ScheduleViewMode = "day" | "week" | "list";

export interface PumpLane {
  id: string;
  code: string;
  name: string;
  boomLength: string;
  operator: string | null;
  branchId?: string | null;
  /** In the booking form on a branch board: the default branch of a pump from another branch. */
  branchName?: string;
  /** On a branch board, a truck from another branch that carries this branch's jobs: its default branch. */
  sharedFrom?: string;
  status: "active" | "standby" | "maintenance";
}

export type DispatchStatus = "unassigned" | "draft" | "dispatched";

export interface ScheduleBooking {
  id: string;
  /** Database id and version of the order, used to save changes. */
  jobId?: string;
  version?: number;
  orderNumber: string;
  /** The branch the order is for, or null when it has none (then every board shows it). */
  branchId?: string | null;
  /** Set by the board when the job is on another branch's truck: the name of the branch it is for. */
  bookedByBranch?: string;
  pumpId: string;
  /** The customer's id: two customers can share a name. */
  customerId?: string;
  customerName: string;
  /** The order's job name, when it has one. */
  jobName?: string;
  jobSiteName: string;
  address?: string;
  /** The whole block on the board: prep before the pour through clean-up. e.g. 6.5 for 6:30 AM. */
  startHour: number;
  durationHours: number; // e.g. 3.5
  /** When the pour itself starts and how long it takes (prep and clean-up not included). */
  pourHour: number;
  pourHours: number;
  /** Drive time into this job, from the shop or the pump's previous job. */
  travelMinutes: number;
  /** The crew drives straight from the previous job on the pump, not from the shop. */
  linkedToPrevious: boolean;
  volumeYards: number;
  status: BookingStatus;
  notes?: string;
  operator?: string | null;
  operatorId?: string | null;
  dispatchStatus?: DispatchStatus;
  dispatchedAt?: string;
  /** When the operator acknowledged the job, e.g. "Dec 19, 11:01 AM". Unset while dispatch still waits for it. */
  acknowledgedAt?: string;
  pourType?: string;
  /** Pump label saved with the booking, e.g. "01 · 34M". Empty until a pump is assigned. */
  pumpCode?: string;
  /** Pump make and model, e.g. "Putzmeister 34Z". */
  pumpModel?: string;
  /** Pour date as yyyy-MM-dd. */
  serviceDate?: string;
  /** IANA timezone saved on the order, e.g. "America/Chicago". */
  timezone?: string;
  supplierName?: string;
  minPumpSize?: string;
  maxPumpSize?: string;
  /** Which side the boom unfolds on; '' when not set. */
  unfoldSide?: 'passenger' | 'driver' | '';
  /** Only for a Pipe Fill pour. */
  pipeFittingSize?: string;
  /** Power lines on site: shown in red wherever the job is. */
  linesOnSite?: boolean;
  /** The order's booking status, e.g. 'pending' until the customer or dispatch confirms it. */
  bookingStatus?: 'pending' | 'inspection_pending' | 'confirmed' | 'turned_in' | 'reviewed' | 'cancelled' | 'no_show';
  /** Real arrival and pour times, e.g. "6:00 AM". */
  arriveByLabel?: string;
  pourTimeLabel?: string;
  /** The job contact saved with the order. */
  contactId?: string;
  contactName?: string;
  contactPhone?: string;
  hasTicket?: boolean;
  ticketStatus?: string;
  /** Where the crew is, from the operator app's steps. */
  fieldStatus?: FieldStatus;
  /** When the operator tapped the step that set fieldStatus, in the order's zone, e.g. "9:12 AM". */
  fieldStatusSince?: string;
  /** The crew left this site for the pump's next job, which comes straight from this one: its number. */
  nextJobNumber?: string;
  /**
   * Set on the card for the part of an overnight order after midnight: the day (yyyy-MM-dd) the order
   * starts on. The card is read only; the whole order lives on that day's board.
   */
  continuesFromDay?: string;
  /** On that after-midnight card: the order itself, with its real day and times, for its popup. */
  wholeOrder?: ScheduleBooking;
  /** An overnight order (on both its cards): the day and time it ends, e.g. "Tue 1:30 AM". */
  endsNextDay?: string;
}

/** The order's field status in the database, plus "at_shop": the operator tapped Arrived at shop and has not left. */
export type FieldStatus = 'scheduled' | 'at_shop' | 'en_route' | 'on_site' | 'pumping' | 'washout' | 'returning' | 'done';

export interface ScheduleFilters {
  searchQuery: string;
  selectedPumpId: string;
  selectedOperator: string;
  viewMode: ScheduleViewMode;
}
