'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { formatInTimeZone } from 'date-fns-tz';

import { authedAction } from '@/server/action';
import { NotFoundError } from '@/server/errors';
import { parseUsAddress } from '@/features/orders/address';
import { toInstant } from '@/features/orders/mappers';
import {
  bookOrderSchema,
  cancelOrderSchema,
  deleteOrderSchema,
  orderWorkSchema,
  dayBlocksSchema,
  dayCountsSchema,
  driveTimeSchema,
  operatorJobsSchema,
  updateOrderSchema,
} from '@/features/orders/schemas';
import { listDayBlocks, listDayCounts, listOperatorJobs } from '@/features/orders/server/queries';
import { DEFAULT_TRAVEL_MINUTES, previousBlock, type PumpSlot } from '@/features/orders/travel';
import { estimateDriveMinutes } from '@/features/orders/server/drive-time';
import {
  driveOrigin,
  readOrderPlace,
  recalculateNextJob,
  travelInto,
} from '@/features/orders/server/travel-chain';
import { sendOperatorDispatchText } from '@/features/notifications/server/operator-dispatch';
import { processNotificationDeliveries } from '@/features/notifications/server/process-deliveries';
import type { Database, Json } from '@/types/database.types';
import type { SupabaseClient } from '@supabase/supabase-js';
import { errorFields, log } from '@/server/log';

const ORDER_EDITORS = ['owner', 'admin', 'dispatcher', 'office'] as const;
const DAY_MS = 86_400_000;

/** Sends any customer texts the database just queued, after the response, so the dispatcher never waits. */
function sendQueuedNotifications() {
  after(async () => {
    try {
      await processNotificationDeliveries();
    } catch (error) {
      // The minute-by-minute run picks the rows up again.
      log('error', 'orders', 'send_queued_failed', errorFields(error));
    }
  });
}

/**
 * After the response: works out the drive time of the job that follows each of these places on a pump,
 * because a job saved, moved or removed there changes where that next job drives from.
 */
function recalculateNeighbours(supabase: SupabaseClient<Database>, slots: PumpSlot[]) {
  if (slots.length === 0) return;
  after(async () => {
    for (const slot of slots) await recalculateNextJob(supabase, slot);
  });
}

/** Texts the operator a link to the job, after the response. */
function textOperatorDispatch(supabase: SupabaseClient<Database>, jobId: string) {
  after(async () => {
    await sendOperatorDispatchText(supabase, jobId);
  });
}

type OrderResult = { id: string; job_number: string; version: number };

function revalidateOrders(jobNumber?: string) {
  revalidatePath('/orders');
  revalidatePath('/schedule');
  if (jobNumber) revalidatePath(`/orders/${jobNumber}`);
}

/** Makes typed text match literally in an ilike filter. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * A typed address becomes one of the customer's saved job sites once the order is confirmed,
 * so it is offered next time. Pending orders stay as typed. Saving the site is a convenience:
 * any problem here is ignored and the order itself is never affected.
 * Returns the order's new version when it linked a site, otherwise the version it was given.
 */
async function saveSiteWhenConfirmed(
  supabase: SupabaseClient<Database>,
  result: OrderResult,
  timezone: string,
): Promise<number> {
  try {
    const { data: job } = await supabase
      .from('jobs')
      .select('booking_status, job_site_id, site_label, customer_id, version, site_latitude, site_longitude')
      .eq('id', result.id)
      .maybeSingle();
    if (!job || ['pending', 'inspection_pending', 'cancelled'].includes(job.booking_status) || job.job_site_id || !job.site_label) {
      return result.version;
    }

    const address = parseUsAddress(job.site_label);
    if (!address) return result.version;

    let existingQuery = supabase
      .from('job_sites')
      .select('id')
      .eq('customer_id', job.customer_id)
      .eq('is_active', true)
      .ilike('city', escapeLike(address.city));
    existingQuery = address.addressLine1
      ? existingQuery.ilike('address_line_1', escapeLike(address.addressLine1))
      : existingQuery.is('address_line_1', null);
    const { data: existing } = await existingQuery.limit(1);
    let siteId = existing?.[0]?.id;
    if (siteId && job.site_latitude != null && job.site_longitude != null) {
      // A saved site that never had a map point gets the one picked on this order.
      await supabase
        .from('job_sites')
        .update({ latitude: job.site_latitude, longitude: job.site_longitude })
        .eq('id', siteId)
        .is('latitude', null);
    }
    if (!siteId) {
      const { data: created, error } = await supabase
        .from('job_sites')
        .insert({
          customer_id: job.customer_id,
          address_line_1: address.addressLine1,
          city: address.city,
          state: address.state,
          postal_code: address.postalCode,
          latitude: job.site_latitude,
          longitude: job.site_longitude,
          timezone,
        })
        .select('id')
        .single();
      if (error) return result.version;
      siteId = created.id;
    }

    const { data: linked, error: linkError } = await supabase.rpc('update_job', {
      p: { id: result.id, version: job.version, job_site_id: siteId } as Json,
    });
    if (linkError) {
      log('warn', 'orders', 'site_link_failed', { jobId: result.id, ...errorFields(linkError) });
      return result.version;
    }
    revalidatePath('/customers');
    return (linked as OrderResult).version;
  } catch (error) {
    log('warn', 'orders', 'save_site_failed', { jobId: result.id, ...errorFields(error) });
    return result.version;
  }
}

/** Form field -> database field, for the fields that need no conversion. */
const FIELD_COLUMNS = {
  customerId: 'customer_id',
  jobSiteId: 'job_site_id',
  siteLabel: 'site_label',
  jobName: 'job_name',
  pourType: 'pour_type',
  supplierName: 'supplier_name',
  prepMinutes: 'prep_minutes',
  pumpMinutes: 'pump_minutes',
  cleanupMinutes: 'cleanup_minutes',
  travelMinutes: 'travel_minutes',
  linkedToPrevious: 'linked_to_previous',
  estimatedYards: 'estimated_yards',
  minPumpSize: 'min_pump_size',
  linesOnSite: 'lines_on_site',
  purchaseOrder: 'purchase_order_number',
  collectOnDelivery: 'collect_on_delivery',
  customerNotes: 'customer_notes',
  siteInstructions: 'site_instructions',
  internalNote: 'internal_note',
  billingService: 'billing_service',
  maxPumpSize: 'max_pump_size',
  unfoldSide: 'unfold_side',
  extraItems: 'extra_items',
  bookingStatus: 'booking_status',
  contactId: 'contact_id',
  equipmentId: 'equipment_id',
  employeeId: 'employee_id',
  secondEmployeeId: 'second_employee_id',
  dispatch: 'dispatch',
} as const;

/** The order's map point for the RPC: both numbers when Google gave a point, otherwise nothing. */
function siteCoordColumns(input: { siteLatitude?: number | null; siteLongitude?: number | null }) {
  return input.siteLatitude != null && input.siteLongitude != null
    ? { site_latitude: input.siteLatitude, site_longitude: input.siteLongitude }
    : {};
}

/**
 * The point to save when an order is edited. A point sent with the edit is saved. A new address
 * sent without one clears the old point, which belonged to the previous address and would be wrong.
 */
async function updatedSiteCoords(
  supabase: SupabaseClient<Database>,
  id: string,
  fields: { siteLabel?: string; siteLatitude?: number | null; siteLongitude?: number | null },
): Promise<{ site_latitude?: number | null; site_longitude?: number | null }> {
  const given = siteCoordColumns(fields);
  if (Object.keys(given).length > 0 || fields.siteLabel === undefined) return given;

  const { data, error } = await supabase.from('jobs').select('site_label').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data || data.site_label === fields.siteLabel) return {};
  return { site_latitude: null, site_longitude: null };
}

/** The place on the board a job takes: its pump, local day and start. Null when it has no pump. */
function pumpSlot(pumpId: string | null | undefined, start: Date, timezone: string, ignoreId?: string): PumpSlot | null {
  if (!pumpId) return null;
  return {
    pumpId,
    serviceDate: formatInTimeZone(start, timezone, 'yyyy-MM-dd'),
    scheduledStart: start.toISOString(),
    ...(ignoreId ? { ignoreId } : {}),
  };
}

export const createOrder = authedAction({
  schema: bookOrderSchema,
  roles: ORDER_EDITORS,
  run: async ({ input, supabase, session }) => {
    const timezone = session.timezone;
    const start = toInstant(input.date, input.pourTime, timezone);
    let end = toInstant(input.date, input.estimatedFinish, timezone);
    if (end <= start) end = new Date(end.getTime() + DAY_MS); // finishes after midnight
    let arrive = toInstant(input.date, input.arriveBy, timezone);
    if (arrive > start) arrive = new Date(arrive.getTime() - DAY_MS);

    const payload: Record<string, unknown> = {
      timezone,
      scheduled_start: start.toISOString(),
      scheduled_end: end.toISOString(),
      arrive_by: arrive.toISOString(),
    };
    for (const [field, column] of Object.entries(FIELD_COLUMNS)) {
      if (field in input) payload[column] = input[field as keyof typeof input];
    }
    Object.assign(payload, siteCoordColumns(input));
    // The form has no travel field: the drive time comes from Google when the order is saved. With a job
    // before it on the same pump and day the crew drives from that job (and the order is linked to it);
    // otherwise from the operator's yard, the pump's branch or the shop.
    const slot = pumpSlot(input.equipmentId, start, timezone);
    if (input.travelMinutes === undefined || input.linkedToPrevious === undefined) {
      const travel = await travelInto(supabase, {
        slot,
        siteLabel: input.siteLabel,
        operatorId: input.employeeId,
        linkedToPrevious: input.linkedToPrevious,
      });
      if (input.travelMinutes === undefined) payload.travel_minutes = travel.minutes ?? DEFAULT_TRAVEL_MINUTES;
      if (input.linkedToPrevious === undefined) payload.linked_to_previous = travel.linked;
    }

    const { data, error } = await supabase.rpc('book_job', { p: payload as Json });
    if (error) throw error;
    const result = data as OrderResult;
    result.version = await saveSiteWhenConfirmed(supabase, result, timezone);
    revalidateOrders(result.job_number);
    if (input.bookingStatus === 'confirmed') sendQueuedNotifications();
    // A job booked between two others changes where the later one drives from.
    if (slot) recalculateNeighbours(supabase, [{ ...slot, ignoreId: result.id }]);
    return result;
  },
});

export const updateOrder = authedAction({
  schema: updateOrderSchema,
  roles: ORDER_EDITORS,
  run: async ({ input, supabase, session }) => {
    const { id, version, date, pourTime, arriveBy, estimatedFinish, durationMinutes, ...fields } = input;
    const payload: Record<string, unknown> = { id, version };
    // Where the order stands now, to see what this save changes (drive time, who to tell).
    const before = await readOrderPlace(supabase, id);
    for (const [field, column] of Object.entries(FIELD_COLUMNS)) {
      const value = fields[field as keyof typeof fields];
      if (value !== undefined) payload[column] = value;
    }

    Object.assign(payload, await updatedSiteCoords(supabase, id, fields));

    // Moving the pour: work out the new start, end and arrival in the order's own timezone.
    if (date || pourTime || arriveBy || estimatedFinish || durationMinutes !== undefined) {
      const { data: current, error: readError } = await supabase
        .from('jobs')
        .select('scheduled_start, scheduled_end, arrive_by, timezone')
        .eq('id', id)
        .maybeSingle();
      if (readError) throw readError;
      if (!current) throw new NotFoundError();

      const tz = current.timezone;
      const oldStart = new Date(current.scheduled_start);
      const oldEnd = new Date(current.scheduled_end);
      const day = date ?? formatInTimeZone(oldStart, tz, 'yyyy-MM-dd');
      const start = toInstant(day, pourTime ?? formatInTimeZone(oldStart, tz, 'h:mm a'), tz);

      let end: Date;
      if (estimatedFinish) {
        end = toInstant(day, estimatedFinish, tz);
        if (end <= start) end = new Date(end.getTime() + DAY_MS);
      } else {
        const length = durationMinutes !== undefined ? durationMinutes * 60_000 : oldEnd.getTime() - oldStart.getTime();
        end = new Date(start.getTime() + length);
      }

      payload.scheduled_start = start.toISOString();
      payload.scheduled_end = end.toISOString();
      if (arriveBy) {
        let arrive = toInstant(day, arriveBy, tz);
        if (arrive > start) arrive = new Date(arrive.getTime() - DAY_MS);
        payload.arrive_by = arrive.toISOString();
      } else if (current.arrive_by) {
        // Keep the same lead time before the pour.
        const lead = oldStart.getTime() - new Date(current.arrive_by).getTime();
        payload.arrive_by = new Date(start.getTime() - lead).toISOString();
      }
    }

    // The drive time depends on the pump, the day, the time, the address and the operator (their yard is
    // the start when no job comes before): work it out again when any of them changes.
    const tz = before?.timezone ?? session.timezone;
    const newStart = new Date(typeof payload.scheduled_start === 'string' ? payload.scheduled_start : (before?.scheduledStart ?? Date.now()));
    const newPumpId = fields.equipmentId !== undefined ? fields.equipmentId : (before?.pumpId ?? null);
    const newOperatorId = fields.employeeId !== undefined ? fields.employeeId : (before?.operatorId ?? null);
    const newSite = fields.siteLabel ?? before?.siteLabel ?? '';
    const newSlot = pumpSlot(newPumpId, newStart, tz, id);
    const oldSlot = before ? pumpSlot(before.pumpId, new Date(before.scheduledStart), before.timezone, id) : null;
    const placeChanged =
      !before ||
      before.pumpId !== newPumpId ||
      newSlot?.serviceDate !== oldSlot?.serviceDate ||
      new Date(before.scheduledStart).getTime() !== newStart.getTime() ||
      before.siteLabel !== newSite;
    if (placeChanged || before?.operatorId !== newOperatorId) {
      if ((fields.travelMinutes === undefined || fields.linkedToPrevious === undefined) && newSite) {
        const travel = await travelInto(supabase, {
          slot: newSlot,
          siteLabel: newSite,
          operatorId: newOperatorId,
          linkedToPrevious: fields.linkedToPrevious,
        });
        // When Google can't say, the order keeps the drive time it has.
        if (fields.travelMinutes === undefined && travel.minutes !== null) payload.travel_minutes = travel.minutes;
        if (fields.linkedToPrevious === undefined) payload.linked_to_previous = travel.linked;
      }
    }

    const { data, error } = await supabase.rpc('update_job', { p: payload as Json });
    if (error) throw error;
    const result = data as OrderResult;
    result.version = await saveSiteWhenConfirmed(supabase, result, session.timezone);
    revalidateOrders(result.job_number);
    if (fields.bookingStatus === 'confirmed' || fields.dispatch) sendQueuedNotifications();
    // Tell the operator, once, when the job goes from not sent to dispatched.
    if (fields.dispatch && before?.dispatchStatus !== 'dispatched') textOperatorDispatch(supabase, id);
    // The jobs after this one, and after where it used to be, may now drive from somewhere else.
    if (placeChanged) {
      const slots: PumpSlot[] = [];
      if (newSlot) slots.push(newSlot);
      if (oldSlot && (!newSlot || oldSlot.pumpId !== newSlot.pumpId || oldSlot.serviceDate !== newSlot.serviceDate || oldSlot.scheduledStart !== newSlot.scheduledStart)) {
        slots.push(oldSlot);
      }
      recalculateNeighbours(supabase, slots);
    }
    return result;
  },
});

/** The place a removed order held on its pump, as the slot whose next job needs a new drive time. */
function nextSlots(place: { pumpId: string | null; scheduledStart: string; timezone: string }, id: string): PumpSlot[] {
  const slot = pumpSlot(place.pumpId, new Date(place.scheduledStart), place.timezone, id);
  return slot ? [slot] : [];
}

export const cancelOrder = authedAction({
  schema: cancelOrderSchema,
  roles: ORDER_EDITORS,
  run: async ({ input, supabase }) => {
    const before = await readOrderPlace(supabase, input.id);
    const { data, error } = await supabase.rpc('cancel_job', {
      p_job: input.id,
      p_reason: input.reason ?? '',
      p_version: input.version,
    });
    if (error) throw error;
    const result = data as OrderResult;
    revalidateOrders(result.job_number);
    // The job after the cancelled one now drives from the job before it (or the yard).
    if (before) recalculateNeighbours(supabase, nextSlots(before, input.id));
    return result;
  },
});

/** Delete order: owners and admins only. Hidden everywhere; an upcoming order is also cancelled. */
export const deleteOrder = authedAction({
  schema: deleteOrderSchema,
  roles: ['owner', 'admin'],
  run: async ({ input, supabase }) => {
    const before = await readOrderPlace(supabase, input.id);
    const { data, error } = await supabase.rpc('delete_job', { p_job: input.id, p_version: input.version });
    if (error) throw error;
    const result = data as OrderResult;
    revalidateOrders(result.job_number);
    if (before) recalculateNeighbours(supabase, nextSlots(before, input.id));
    return result;
  },
});

/** Where the operator is with a job, in words, for the delete warning. */
const STEP_WORDS: Record<string, string> = {
  arrived_shop: 'at the shop',
  departed_shop: 'on the way',
  arrived_site: 'on site',
  departed_site: 'done on site, work ticket not sent yet',
};

/**
 * Whether an operator is working on this order right now: they have tapped a step and not sent the
 * work ticket. Delete order shows a red warning then, because deleting stops their work ticket.
 */
export const getOrderWork = authedAction({
  schema: orderWorkSchema,
  roles: ['owner', 'admin'],
  run: async ({ input, supabase }) => {
    const [steps, ticket, job] = await Promise.all([
      supabase
        .from('job_step_events')
        .select('step, at, employee_id')
        .eq('job_id', input.id)
        .is('undone_at', null)
        .order('at', { ascending: false })
        .limit(1),
      supabase.from('work_tickets').select('status').eq('job_id', input.id).maybeSingle(),
      supabase.from('jobs').select('timezone').eq('id', input.id).maybeSingle(),
    ]);
    if (steps.error) throw steps.error;
    if (ticket.error) throw ticket.error;
    if (job.error) throw job.error;
    const last = steps.data?.[0];
    if (!last || ticket.data?.status === 'submitted') return null;

    const { data: operator, error } = await supabase
      .from('employees')
      .select('first_name, last_name')
      .eq('id', last.employee_id)
      .maybeSingle();
    if (error) throw error;
    return {
      operatorName: [operator?.first_name, operator?.last_name].filter(Boolean).join(' ') || 'The operator',
      where: STEP_WORDS[last.step] ?? 'working on it',
      since: formatInTimeZone(last.at, job.data?.timezone ?? 'America/New_York', 'h:mm a'),
    };
  },
});

/** Day counts for the schedule calendar when it is moved to another month. Read only. */
export const getDayCounts = authedAction({
  schema: dayCountsSchema,
  roles: ['owner', 'admin', 'dispatcher', 'office', 'operator', 'mechanic', 'accountant', 'read_only'],
  run: async ({ input }) => listDayCounts(input.from, input.to),
});

/** The pours already on pumps that day, so the order form can warn about an overlap. Read only. */
export const getDayBlocks = authedAction({
  schema: dayBlocksSchema,
  roles: ['owner', 'admin', 'dispatcher', 'office', 'operator', 'mechanic', 'accountant', 'read_only'],
  run: async ({ input }) => listDayBlocks(input.date),
});

/**
 * Drive time into a new job, from Google: from the pump's previous job when linked, else from the
 * operator's home yard, else the pump's branch, else the main branch. Read only. Minutes is null when Google could not say; the form keeps its own value.
 */
export const getDriveTime = authedAction({
  schema: driveTimeSchema,
  roles: ORDER_EDITORS,
  run: async ({ input }) => {
    const blocks = await listDayBlocks(input.date);
    const previous = input.linked ? previousBlock(blocks, input.pumpId, input.startHour, input.ignoreId) : null;
    if (previous) {
      return { minutes: await estimateDriveMinutes(previous.siteAddress, input.destination), from: 'job' as const, yardName: null };
    }
    // Not linked: from the operator's yard, else the pump's branch, else the main branch.
    const origin = await driveOrigin(input.operatorId, input.pumpId);
    if (!origin) return { minutes: null, from: 'shop' as const, yardName: null };
    const minutes = await estimateDriveMinutes(origin.address, input.destination);
    return { minutes, from: origin.from, yardName: origin.yardName };
  },
});

/** The open jobs an operator is on, shown in the delete confirmation. Read only. */
export const getOperatorJobs = authedAction({
  schema: operatorJobsSchema,
  roles: ['owner', 'admin', 'dispatcher', 'office', 'operator', 'mechanic', 'accountant', 'read_only'],
  run: async ({ input }) => listOperatorJobs(input.id),
});
