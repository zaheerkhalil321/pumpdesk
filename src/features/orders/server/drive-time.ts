import 'server-only';
import { errorFields, log } from '@/server/log';

const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const CACHE_LIMIT = 500;
const TIMEOUT_MS = 8_000;
/** Traffic changes, so an answer is only reused for a short while (typing in the form, then saving it). */
const CACHE_MS = 10 * 60_000;
/** Google takes a departure time, not an arrival time: the crew is taken to leave about this long before. */
const LEAD_MS = 30 * 60_000;

/** Drive times just looked up on this server, so the same trip is not asked about twice in a row. */
const cache = new Map<string, { minutes: number; at: number }>();

/** When the crew leaves, for Google's traffic. Null (leave now) for a time that has passed or is not given. */
function departureFor(onSiteAt: Date | undefined): string | null {
  if (!onSiteAt) return null;
  const leaves = onSiteAt.getTime() - LEAD_MS;
  return leaves > Date.now() + 60_000 ? new Date(leaves).toISOString() : null;
}

type RoutesResponse = { routes?: { duration?: string }[] };

/** A place to drive from or to: typed text, or an address with the map point Google gave when it was picked. */
export type RoutePlace = string | { address: string; latitude: number | null; longitude: number | null };

/** The exact map point when the place has one (no guessing from text), else its address. */
function waypoint(place: RoutePlace) {
  if (typeof place !== 'string' && place.latitude != null && place.longitude != null) {
    return { key: `${place.latitude},${place.longitude}`, body: { location: { latLng: { latitude: place.latitude, longitude: place.longitude } } } };
  }
  const address = (typeof place === 'string' ? place : place.address).trim();
  return { key: address.toLowerCase(), body: address ? { address } : null };
}

/**
 * Minutes to drive from one address to another, from Google Routes with the traffic expected for a crew
 * due on site at `onSiteAt`. To the nearest minute, never made up: null when there is no key, Google says
 * no, or an address is not found.
 */
export async function estimateDriveMinutes(origin: RoutePlace, destination: RoutePlace, onSiteAt?: Date): Promise<number | null> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  const from = waypoint(origin);
  const to = waypoint(destination);
  if (!apiKey || !from.body || !to.body) return null;

  const departureTime = departureFor(onSiteAt);
  const cacheKey = `${from.key}|${to.key}|${departureTime ?? 'now'}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.minutes;

  try {
    const response = await fetch(ROUTES_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.duration',
      },
      body: JSON.stringify({
        origin: from.body,
        destination: to.body,
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
        ...(departureTime ? { departureTime } : {}),
        regionCode: 'us',
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      log('error', 'google_routes', 'rejected', { httpStatus: response.status, error: detail.slice(0, 300) });
      return null;
    }

    const seconds = Number.parseInt(((await response.json()) as RoutesResponse).routes?.[0]?.duration ?? '', 10);
    if (!Number.isFinite(seconds)) {
      log('warn', 'google_routes', 'no_route');
      return null;
    }

    const minutes = Math.max(1, Math.round(seconds / 60));
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(cacheKey, { minutes, at: Date.now() });
    return minutes;
  } catch (error) {
    log('error', 'google_routes', 'request_failed', errorFields(error));
    return null;
  }
}
