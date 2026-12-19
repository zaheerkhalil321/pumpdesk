import type { ExtraItem } from '@/features/orders/extra-items';
import type { OrderFormInventoryItem } from '@/features/inventory/types';
import type { OrderFormPourType } from '@/features/pour-types/types';
import type { OrderFormSupplier } from '@/features/suppliers/types';
import type { OrderStatus } from '@/features/orders/statuses';
import type { TicketItem } from '@/features/tickets/types';

/** Which side of the truck the boom unfolds on. */
export type UnfoldSide = 'passenger' | 'driver';

/** Real records the New order and quick-booking forms offer in their dropdowns. */

export interface OrderFormContact {
  id: string;
  name: string;
  /** Job title, e.g. "Superintendent". Empty when not set. */
  role: string;
  phone: string;
}

export interface OrderFormSite {
  id: string;
  /** What the picker shows, e.g. "Rockland Medical Plaza · Rockland, ME". */
  label: string;
  /** Text copied into the job site field. */
  address: string;
}

export interface OrderFormCustomer {
  id: string;
  name: string;
  /** Marked inactive: only loaded so an existing order of theirs can still be edited. */
  inactive?: boolean;
  contacts: OrderFormContact[];
  sites: OrderFormSite[];
}

export interface OrderFormPump {
  id: string;
  /** Short code, e.g. "01 · 34M". */
  code: string;
  /** Picker label, e.g. "01 · 34M Putzmeister". */
  label: string;
  /** Size group used for "minimum pump size", e.g. "34 m" or "Line pump". */
  sizeLabel: string;
  model: string;
  boomLength: string;
  /** Hourly rate set on the pump, e.g. "$195 / hr". Empty when no rate is set. */
  hourlyRate: string;
  defaultOperatorId: string | null;
  defaultOperatorName: string;
}

export interface OrderFormOperator {
  id: string;
  name: string;
  phone: string;
}

export interface OrderFormOptions {
  customers: OrderFormCustomer[];
  pumps: OrderFormPump[];
  operators: OrderFormOperator[];
  suppliers: OrderFormSupplier[];
  /** The company's active inventory items, for Equipment & supplies. */
  inventory: OrderFormInventoryItem[];
  /** Every pour type: the forms offer the active ones and show inactive ones greyed out at the end. */
  pourTypes: OrderFormPourType[];
  /** The company's active branches, HQ first, for the order's Branch field. */
  branches: OrderFormBranch[];
}

export interface OrderFormBranch {
  id: string;
  name: string;
}

/** Orders on each day, keyed by yyyy-MM-dd. Days with no orders are left out. */
export type DayCounts = Record<string, { total: number; pending: number }>;

/** One pour on a pump, just enough to tell whether a new pour would overlap it. */
export interface DayBlock {
  id: string;
  pumpId: string;
  /** Hours from midnight, e.g. 7.5 for 7:30 AM. */
  startHour: number;
  durationHours: number;
  /** Drive time into this job, from the shop or the pump's previous job. */
  travelMinutes: number;
  /** The crew drives straight from the previous job on the pump, not from the shop. */
  linkedToPrevious: boolean;
  /** Where the pour is, as typed or saved with the order. */
  siteAddress: string;
  customerName: string;
  orderNumber: string;
  /** The after-midnight part of an overnight order from the day before: the day it starts. */
  continuesFromDay?: string;
  /** The real pour start, e.g. "10:00 PM", for the overlap warning. */
  pourTimeLabel?: string;
}

/** An open job an operator is on, listed before they are deleted. */
export interface OperatorJob {
  id: string;
  jobNumber: string;
  customerName: string;
  /** "Thu, Oct 29" */
  dateLabel: string;
  /** "7:00 AM" */
  timeLabel: string;
  /** Empty until a pump is assigned. */
  pumpCode: string;
  /** Already sent to the operator, so they will need telling again. */
  dispatched: boolean;
  isAdditionalOperator: boolean;
}

/** Numbers shown on the sidebar links. */
export interface NavCounts {
  /** Pours scheduled for today. */
  today: number;
  /** Orders that are not cancelled and not in the past. */
  orders: number;
  /** Work tickets submitted and awaiting office review. */
  tickets?: number;
}

/** One row of the Orders list. */
export interface OrderItem {
  /** Order number, e.g. "ORD-1001". It is also what the order page URL uses. */
  id: string;
  /** Database id of the order. */
  jobId: string;
  serviceDate: string;
  dateTimestamp: number;
  pourTime: string;
  customer: string;
  jobSite: string;
  pump: string;
  pumpModel: string;
  operator: string;
  /** The operator's phone, or empty when they have none. */
  operatorPhone: string;
  /** Database id of the assigned operator, for calling them from the list. */
  operatorId: string | null;
  isUnassigned?: boolean;
  status: OrderStatus;
  invoiceStatus: 'Not created' | 'Create invoice' | 'Paid';
  volumeYards?: number;
  hasTicket?: boolean;
  ticketStatus?: string;
}

/** Everything the order page shows and edits. */
export interface FullOrderData {
  id: string;
  jobId: string;
  version: number;
  customerId: string;
  contactId: string | null;
  /** The branch the order is for, or null when it has none. */
  branchId: string | null;
  pumpId: string | null;
  operatorId: string | null;
  secondOperatorId: string | null;
  secondOperatorName: string;
  maxPumpSize: string;
  /** '' when not set. */
  unfoldSide: UnfoldSide | '';
  /** Only for a Pipe Fill pour; '' when not set. */
  pipeFittingSize: string;
  /** Drive time into the job, worked out from Google when the order is saved. */
  travelMinutes: number;
  /** The operator comes straight from the pump's previous job, not from the yard or branch. */
  linkedToPrevious: boolean;
  /** Who booked the order (the person logged in). Empty when not known. */
  createdByName: string;
  supplierName: string;
  linesOnSite: boolean;
  customerNotes: string;
  internalNote: string;
  billingService: string;
  extraItems: ExtraItem[];
  dispatchStatus: 'unassigned' | 'assigned' | 'dispatched' | 'acknowledged';
  /** When the operator acknowledged the job, e.g. "Dec 19, 11:01 AM". */
  acknowledgedAt?: string;
  customer: string;
  customerPhone: string;
  customerContact: string;
  jobName: string;
  status: OrderStatus;
  pourType: string;
  locationCity: string;
  serviceDate: string;
  /** Pour date as yyyy-MM-dd, for the date picker and for saving. */
  serviceDateIso: string;
  arriveBy: string;
  pourTime: string;
  estimatedEnd: string;
  /** An overnight order: the day and time it ends, e.g. "Tue 1:30 AM". */
  endsNextDay?: string;
  /** The order's own IANA timezone; every time above is in it. */
  timezone: string;
  volumeYards: number;
  jobSiteAddress: string;
  jobSiteCityZip: string;
  directionsUrl: string;
  pumpRequested: string;
  purchaseOrder: string;
  siteInstructions: string;
  assignedPumpCode: string;
  assignedPumpType: string;
  assignedOperator: string;
  operatorPhone: string;
  workTicketNumber: string;
  workTicketStatus: string;
  invoiceStatus: string;
  collectOnDelivery: boolean;
  notifyOperator: boolean;
  adjustedYards: number;
  adjustedTravel: number;
  adjustedPrep: number;
  adjustedPour: number;
  adjustedCleanup: number;
  /** The operator's work ticket, once one is started. */
  ticket?: TicketItem | null;
}
