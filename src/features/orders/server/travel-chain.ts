import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { getPumpBranchAddress, getShopAddress } from '@/features/company/server/queries';
import { estimateDriveMinutes } from '@/features/orders/server/drive-time';
import { findNextJob, findPreviousJob, type PumpJob, type PumpSlot } from '@/features/orders/travel';
import { getOperatorYard } from '@/features/yards/server/queries';
import { errorFields, log } from '@/server/log';
import type { Database, Json } from '@/types/database.types';

type Supabase = SupabaseClient<Database>;

/**
 * Where the crew drives from into a job when no job comes before it: the operator's home yard, else the
 * branch the pump works out of, else the main branch (the shop).
 */
export async function driveOrigin(operatorId: string | null | undefined, pumpId: string | null | undefined) {
  const yard = operatorId ? await getOperatorYard(operatorId) : null;
  if (yard) return { address: yard.address, from: 'yard' as const, yardName: yard.name };
  const branch = pumpId ? await getPumpBranchAddress(pumpId) : null;
  if (branch) return { address: branch, from: 'shop' as const, yardName: null };
  const shop = await getShopAddress();
  return shop ? { address: shop, from: 'shop' as const, yardName: null } : null;
}

/** Google's drive time from the yard, branch or shop into a job, or null when Google can't say. */
export async function travelMinutesFor(
  destination: string,
  operatorId: string | null | undefined,
  pumpId: string | null | undefined,
): Promise<number | null> {
  try {
    const origin = await driveOrigin(operatorId, pumpId);
    if (!origin) log('warn', 'drive_time', 'no_origin', { operatorId: operatorId ?? null, pumpId: pumpId ?? null });
    return origin ? await estimateDriveMinutes(origin.address, destination) : null;
  } catch (error) {
    log('error', 'drive_time', 'origin_failed', errorFields(error));
    return null;
  }
}

/** A job on a pump, with what is needed to change its drive time. */
export interface PumpDayJob extends PumpJob {
  version: number;
  travelMinutes: number;
  linkedToPrevious: boolean;
}

/** The open jobs on one pump on one local day (yyyy-MM-dd). Read through the user's client, so RLS applies. */
export async function loadPumpJobs(supabase: Supabase, pumpId: string, serviceDate: string): Promise<PumpDayJob[]> {
  const { data: links, error: linkError } = await supabase
    .from('job_equipment_assignments')
    .select('job_id')
    .eq('equipment_id', pumpId)
    .is('released_at', null);
  if (linkError) throw linkError;
  const ids = (links ?? []).map((link) => link.job_id);
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from('jobs')
    .select('id, site_label, scheduled_start, service_date, booking_status, deleted_at, version, travel_minutes, linked_to_previous')
    .in('id', ids)
    .eq('service_date', serviceDate)
    .neq('booking_status', 'cancelled')
    .is('deleted_at', null);
  if (error) throw error;
  return (data ?? []).map((job) => ({
    id: job.id,
    pumpId,
    serviceDate: job.service_date,
    scheduledStart: job.scheduled_start,
    siteLabel: job.site_label,
    bookingStatus: job.booking_status,
    deletedAt: job.deleted_at,
    version: job.version,
    travelMinutes: job.travel_minutes,
    linkedToPrevious: job.linked_to_previous,
  }));
}

export interface TravelInto {
  /** Google's drive time, or null when Google could not say. */
  minutes: number | null;
  /** The job drives from the job before it on the pump (otherwise from the yard or shop). */
  linked: boolean;
}

/**
 * The drive into a job being saved. When another job comes before it on the same pump and day, the crew
 * drives from that job's address and the job is linked to it. Otherwise it drives from the yard or shop.
 * A dispatcher's own `linkedToPrevious` is kept: false means "from the yard" even with a job before it.
 */
export async function travelInto(
  supabase: Supabase,
  job: {
    slot: PumpSlot | null;
    siteLabel: string;
    operatorId: string | null | undefined;
    linkedToPrevious?: boolean;
  },
): Promise<TravelInto> {
  const pumpId = job.slot?.pumpId ?? null;
  let previous: PumpDayJob | null = null;
  if (job.slot && job.linkedToPrevious !== false) {
    try {
      previous = findPreviousJob(await loadPumpJobs(supabase, job.slot.pumpId, job.slot.serviceDate), job.slot);
    } catch (error) {
      log('error', 'drive_time', 'previous_job_failed', errorFields(error));
    }
  }
  if (previous) {
    return { minutes: await estimateDriveMinutes(previous.siteLabel, job.siteLabel), linked: true };
  }
  return {
    minutes: await travelMinutesFor(job.siteLabel, job.operatorId, pumpId),
    linked: false,
  };
}

/**
 * Works out the drive time of the job that follows a place on a pump (a job that was just saved, moved,
 * cancelled or deleted there), because it may now drive from somewhere else. One Google lookup at most.
 * Any problem is logged and ignored: the order that was saved is never affected.
 */
export async function recalculateNextJob(supabase: Supabase, slot: PumpSlot): Promise<void> {
  try {
    const jobs = await loadPumpJobs(supabase, slot.pumpId, slot.serviceDate);
    const next = findNextJob(jobs, slot);
    if (!next) return;

    const previous = findPreviousJob(jobs, { ...slot, scheduledStart: next.scheduledStart, ignoreId: next.id });
    let minutes: number | null;
    if (previous) {
      minutes = await estimateDriveMinutes(previous.siteLabel, next.siteLabel);
    } else {
      const { data: operator, error } = await supabase
        .from('job_employee_assignments')
        .select('employee_id')
        .eq('job_id', next.id)
        .eq('assignment_type', 'primary_operator')
        .is('released_at', null)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      minutes = await travelMinutesFor(next.siteLabel, operator?.employee_id, slot.pumpId);
    }

    const linked = previous !== null;
    const changes: Record<string, unknown> = {};
    if (minutes !== null && minutes !== next.travelMinutes) changes.travel_minutes = minutes;
    if (linked !== next.linkedToPrevious) changes.linked_to_previous = linked;
    if (Object.keys(changes).length === 0) return;

    const { error } = await supabase.rpc('update_job', { p: { id: next.id, version: next.version, ...changes } as Json });
    // Someone saved that order at the same moment: their save already worked out its own drive time.
    if (error) log('warn', 'drive_time', 'next_job_update_failed', { jobId: next.id, ...errorFields(error) });
  } catch (error) {
    log('error', 'drive_time', 'next_job_failed', errorFields(error));
  }
}

/** Where an order stands now: its pump, operator, day, start and address, before a change is saved. */
export interface OrderPlace {
  pumpId: string | null;
  operatorId: string | null;
  scheduledStart: string;
  serviceDate: string;
  timezone: string;
  siteLabel: string;
  dispatchStatus: string;
}

export async function readOrderPlace(supabase: Supabase, jobId: string): Promise<OrderPlace | null> {
  const [job, pump, operator] = await Promise.all([
    supabase
      .from('jobs')
      .select('scheduled_start, service_date, timezone, site_label, dispatch_status')
      .eq('id', jobId)
      .maybeSingle(),
    supabase.from('job_equipment_assignments').select('equipment_id').eq('job_id', jobId).is('released_at', null).limit(1).maybeSingle(),
    supabase
      .from('job_employee_assignments')
      .select('employee_id')
      .eq('job_id', jobId)
      .eq('assignment_type', 'primary_operator')
      .is('released_at', null)
      .limit(1)
      .maybeSingle(),
  ]);
  for (const result of [job, pump, operator]) {
    if (result.error) throw result.error;
  }
  if (!job.data) return null;
  return {
    pumpId: pump.data?.equipment_id ?? null,
    operatorId: operator.data?.employee_id ?? null,
    scheduledStart: job.data.scheduled_start,
    serviceDate: job.data.service_date,
    timezone: job.data.timezone,
    siteLabel: job.data.site_label,
    dispatchStatus: job.data.dispatch_status,
  };
}
