import 'server-only';

import { boardNowIn } from '@/components/schedule/live-status';
import type { ScheduleBooking } from '@/components/schedule/schedule-types';
import { truckPlaceOf, type TruckPlace } from '@/components/schedule/truck-place';
import { listBranches } from '@/features/branches/server/queries';
import type { BranchItem } from '@/features/branches/types';
import { routableAddress } from '@/features/company/shop-address';
import { getPumpDisplayName } from '@/features/fleet/format';
import { listPumps } from '@/features/fleet/server/queries';
import type { MapTruck } from '@/features/map/types';
import { parseUsAddress } from '@/features/orders/address';
import { boardDay } from '@/features/orders/board-day';
import { clockFromHour } from '@/features/orders/mappers';
import { listScheduleWindow } from '@/features/orders/server/queries';
import type { Coords } from '@/features/places/coords';
import { findAddressPoint, knownPointOf } from '@/features/places/server/find-address';
import { mayAskGoogle } from '@/server/rate-limit';
import { requireSession } from '@/server/session';
import { createClient } from '@/server/supabase';

type Spot = { coords: Coords | null; address: string | null };

const pointOf = (latitude: number | string | null, longitude: number | string | null): Coords | null =>
  latitude === null || longitude === null ? null : { latitude: Number(latitude), longitude: Number(longitude) };

/** The saved map points of these jobs' sites: the order's own, else its saved site's. */
async function savedSitePoints(jobIds: string[]): Promise<Map<string, Coords>> {
  if (jobIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('jobs')
    .select('id, site_latitude, site_longitude, site:job_sites(latitude, longitude)')
    .in('id', jobIds);
  if (error) throw error;
  return new Map(
    data.flatMap((job) => {
      const coords = pointOf(job.site_latitude, job.site_longitude) ?? (job.site ? pointOf(job.site.latitude, job.site.longitude) : null);
      return coords ? [[job.id, coords] as const] : [];
    }),
  );
}

/** A truck's yard: its default branch, or the main one. */
function yardOf(branchId: string | null, branches: readonly BranchItem[]): Spot {
  const branch = branches.find((b) => b.id === branchId) ?? branches.find((b) => b.isHq);
  if (!branch) return { coords: null, address: null };
  return {
    coords: pointOf(branch.latitude, branch.longitude),
    address: routableAddress({
      address_line_1: branch.streetAddress,
      city: branch.city,
      state: branch.state,
      postal_code: branch.zipCode,
    }),
  };
}

/** A site typed without its town and state ("Route 1 and Elm") is looked for in the main branch's state, not all over the US. */
function searchableAddress(address: string, branches: readonly BranchItem[]): string {
  const state = branches.find((b) => b.isHq)?.state;
  return parseUsAddress(address) || !state ? address : `${address}, ${state}`;
}

/** What the truck's card says about its job. */
function jobOf(jobId: string | undefined, bookings: readonly ScheduleBooking[]): MapTruck['job'] {
  const found = bookings.find((b) => b.jobId === jobId);
  // The after-midnight part of last night's job has no pour time of its own.
  const booking = found?.wholeOrder ?? found;
  if (!booking) return null;
  return {
    customerName: booking.customerName,
    operator: booking.operator ?? null,
    pourTime: booking.pourTimeLabel ?? clockFromHour(booking.pourHour),
    volume: booking.volumeYards,
  };
}

/** Points for addresses saved without one, from Google. Nothing is asked twice, nor past this person's limit. */
async function lookUp(addresses: string[]): Promise<Map<string, Coords | null>> {
  const wanted = [...new Set(addresses)];
  const isNew = wanted.some((address) => knownPointOf(address) === undefined);
  const mayAsk = isNew && (await mayAskGoogle(await createClient()));
  return new Map(
    await Promise.all(
      wanted.map(async (address) => {
        const known = knownPointOf(address);
        return [address, known !== undefined ? known : mayAsk ? await findAddressPoint(address) : null] as const;
      }),
    ),
  );
}

/** Every truck with where it is now, from the steps its operator taps (not GPS). */
export async function listTrucksOnMap(): Promise<MapTruck[]> {
  const session = await requireSession();
  const now = boardNowIn(session.timezone);
  const [pumps, branches, bookings] = await Promise.all([
    listPumps(),
    listBranches(),
    listScheduleWindow({ from: now.date, to: now.date }),
  ]);
  const { allBookings } = boardDay({ date: now.date, bookings, pumps: [], branches: [], branchId: null, isWeekView: false });

  const trucks = pumps.map((pump) => ({ pump, place: truckPlaceOf(pump.id, allBookings, now) }));
  const onSite = trucks.flatMap(({ place }) => (place?.spot === 'site' && place.jobId ? [place.jobId] : []));
  const sitePoints = await savedSitePoints(onSite);

  const spotOf = (branchId: string | null, place: TruckPlace | null): Spot => {
    if (place?.spot === 'shop') return yardOf(branchId, branches);
    if (place?.spot === 'site') return { coords: sitePoints.get(place.jobId ?? '') ?? null, address: searchableAddress(place.address, branches) };
    return { coords: null, address: null };
  };
  const placed = trucks.map(({ pump, place }) => ({ pump, place, spot: spotOf(pump.branchId, place) }));
  const found = await lookUp(placed.flatMap(({ spot }) => (!spot.coords && spot.address ? [spot.address] : [])));

  return placed.map(({ pump, place, spot }) => ({
    pumpId: pump.id,
    name: getPumpDisplayName(pump),
    model: `${pump.make} ${pump.model}`.trim(),
    place,
    coords: spot.coords ?? found.get(spot.address ?? '') ?? null,
    job: place && jobOf(place.jobId, allBookings),
  }));
}

/** The middle of the continental US, for a company whose main branch has no address Google knows. */
const NO_HOME: Coords = { latitude: 39.8283, longitude: -98.5795 };

/** Where the map opens before any truck has a pin: the main branch. */
export async function getMapHome(): Promise<Coords> {
  const { coords, address } = yardOf(null, await listBranches());
  if (coords || !address) return coords ?? NO_HOME;
  return (await lookUp([address])).get(address) ?? NO_HOME;
}
