/** View models the fleet and crew screens render. Mappers turn database rows into these. */

export type EquipmentType = 'all' | 'boom_pump' | 'line_pump';
export type EquipmentStatus = 'all' | 'available' | 'maintenance';

export interface DefaultOperatorInfo {
  id: string;
  name: string;
  role: string;
  badge?: string | null;
}

export interface TodayAvailability {
  /** "booked" is filled in once booking exists (Step 3). */
  type: 'booked' | 'available' | 'maintenance';
  label: string;
}

export interface NextInspectionInfo {
  /** Display text, e.g. "Nov 12, 2026". Empty when no date is set. */
  date: string;
  /** ISO date (yyyy-mm-dd) for form inputs. Empty when no date is set. */
  iso: string;
  dueSoon?: boolean;
}

export interface PumpItem {
  id: string;
  unitNumber: string;
  make: string;
  model: string;
  type: 'boom_pump' | 'line_pump';
  typeLabel: string;
  boomSize?: number;
  horizontalReach?: number;
  boomLength: string;
  defaultOperator: DefaultOperatorInfo;
  /** The branch the pump works out of, or null when none is set. */
  branchId: string | null;
  todayStatus: TodayAvailability;
  nextInspection: NextInspectionInfo;
  status: 'available' | 'maintenance';
  /** Empty when no rate is set. */
  hourlyRate: number | string;
  /** Empty when the pump has no minimum of its own and the company's counts. */
  minHours: string | number;
  inMaintenance: boolean;
  maintenanceNote?: string;
  /** yyyy-mm-dd when a pump in maintenance returns to service; empty when no date is set. */
  availableAgainOn: string;
  year?: string;
}

export interface OperatorEmergencyContact {
  id: string;
  name: string;
  /** Empty when not given. */
  relationship: string;
  /** Display format, e.g. (207) 555-0134. */
  phone: string;
}

export interface OperatorItem {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  role: string;
  phone: string;
  email: string;
  branch: string;
  branchId: string | null;
  /** The yard the operator starts the day from. Travel time to a job is worked out from it. */
  homeYardId: string | null;
  /** The home yard's name, or empty when the operator starts from the shop. */
  homeYard: string;
  defaultPump?: string;
  todayStatus: {
    type: 'assigned' | 'available' | 'time_off';
    label: string;
  };
  status: 'Active' | 'Inactive';
  /** First one is the primary contact. Only loaded on the operator's own page; empty in lists. */
  emergencyContacts: OperatorEmergencyContact[];
  cdlExpiresOn: string;
  medicalCertExpiresOn: string;
  credentialAlert?: {
    title: string;
    date: string;
    daysRemaining: number;
  } | null;
}

/** One expiring (or expired) operator credential, shown on the schedule page. */
export interface CredentialAlertItem {
  operatorId: string;
  operatorName: string;
  title: string;
  date: string;
  daysRemaining: number;
}

export interface BranchOption {
  value: string;
  label: string;
  /** Switched off: only shown for a pump or operator that is already on it. */
  inactive?: boolean;
  badge?: string;
  badgeClassName?: string;
}
