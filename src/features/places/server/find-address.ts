import 'server-only';

import { parseLocation, type Coords } from '@/features/places/coords';
import { errorFields, log } from '@/server/log';

const SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const TIMEOUT_MS = 5_000;
/** Google lets a map point be kept for up to 30 days. */
const KEEP_SECONDS = 30 * 24 * 60 * 60;
const CACHE_LIMIT = 500;

/** Points found on this server, and addresses Google does not know (null), so none is asked about on every refresh. */
const cache = new Map<string, { coords: Coords | null; at: number }>();

const keyOf = (address: string) => address.trim().toLowerCase();

/** The answer already known for an address: its point, null when Google has none, undefined when never asked. */
export function knownPointOf(address: string): Coords | null | undefined {
  const known = cache.get(keyOf(address));
  return known && Date.now() - known.at < KEEP_SECONDS * 1000 ? known.coords : undefined;
}

/**
 * The map point of a typed address (Places API New, Text Search, location only). Null when there is no key,
 * Google says no, or the address is not found: the truck is then listed without a pin.
 */
export async function findAddressPoint(address: string): Promise<Coords | null> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  const textQuery = address.trim();
  if (!apiKey || !textQuery) return null;

  try {
    const response = await fetch(SEARCH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'places.location' },
      body: JSON.stringify({ textQuery, pageSize: 1, regionCode: 'US' }),
      next: { revalidate: KEEP_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      log('error', 'google_places_search', 'rejected', { httpStatus: response.status, error: detail.slice(0, 300) });
      return null;
    }
    const data = (await response.json()) as { places?: { location?: unknown }[] };
    const coords = parseLocation(data.places?.[0]?.location);
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(keyOf(address), { coords, at: Date.now() });
    return coords;
  } catch (error) {
    log('error', 'google_places_search', 'request_failed', errorFields(error));
    return null;
  }
}
