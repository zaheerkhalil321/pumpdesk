#!/usr/bin/env node
/**
 * Fills the map point (latitude/longitude) of addresses saved before points were kept: yards, branches,
 * the company, customers, job sites and orders. Each address is looked up once with Google Places
 * (Text Search, the same key the app uses) and only the best match is kept.
 *
 * Dry run by default: it prints "typed address -> Google's address" for every row and changes nothing.
 * Read the list, then run again with --apply to save the points. Rows that already have a point are
 * never touched, and an address with no town (just a name like "Randy's") is skipped, not guessed.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... GOOGLE_PLACES_API_KEY=... \
 *     node scripts/backfill-address-points.mjs [--apply]
 *
 * Local: SUPABASE_URL and the service role key come from `supabase status -o env` (API_URL, SERVICE_ROLE_KEY).
 * Uses only Node's built-in fetch (Node 18+), so it needs no packages.
 */

const APPLY = process.argv.includes('--apply');
const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/+$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const GOOGLE_KEY = process.env.GOOGLE_PLACES_API_KEY;

if (!SUPABASE_URL || !SERVICE_KEY || !GOOGLE_KEY) {
  console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and GOOGLE_PLACES_API_KEY.');
  process.exit(1);
}

const db = (path, init = {}) =>
  fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  }).then(async (res) => {
    if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path}: ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  });

const parts = (row) =>
  [row.address_line_1, row.city, [row.state, row.postal_code].filter(Boolean).join(' ')]
    .map((p) => (p ?? '').trim())
    .filter(Boolean)
    .join(', ');

/** What to look up per table, and which columns hold the point. */
const TABLES = [
  { table: 'yards', select: 'id,name,address', text: (r) => r.address, lat: 'latitude', lng: 'longitude' },
  { table: 'branches', select: 'id,name,address_line_1,city,state,postal_code', text: parts, lat: 'latitude', lng: 'longitude', extra: '&deleted_at=is.null' },
  { table: 'companies', select: 'id,display_name,address_line_1,city,state,postal_code', text: parts, lat: 'latitude', lng: 'longitude' },
  { table: 'customers', select: 'id,business_name,address_line_1,city,state,postal_code', text: parts, lat: 'latitude', lng: 'longitude', extra: '&deleted_at=is.null' },
  { table: 'job_sites', select: 'id,name,address_line_1,city,state,postal_code', text: parts, lat: 'latitude', lng: 'longitude' },
  { table: 'jobs', select: 'id,job_number,site_label', text: (r) => r.site_label, lat: 'site_latitude', lng: 'site_longitude', extra: '&deleted_at=is.null' },
];

/** A town is needed (a comma after the street or name); a bare name is never guessed. */
const lookable = (text) => typeof text === 'string' && text.trim().length >= 5 && text.includes(',');

/**
 * Google always answers with something, even for a made-up or mistyped address ("24 Main St, Rockland"
 * came back as Rockport). A point is kept only when Google's address has the same house number and the
 * same town as the typed one; anything else is listed as "check" and not saved.
 */
function sameAddress(typed, google) {
  const norm = (s) => s.toLowerCase().replace(/[.#]/g, '').replace(/\s+/g, ' ').trim();
  const t = typed.split(',').map(norm).filter((p) => p && !/^(usa|us|united states)$/.test(p));
  const g = norm(google);
  const number = /^(\d+[a-z]?)\b/.exec(t[0] ?? '')?.[1];
  const street = g.split(',')[0];
  if (number && !new RegExp(`(^|\\s)${number}\\b`).test(street)) return false;
  // And the same street name: its first word ("main" in "142 Main Street").
  const streetWord = /^\d+[a-z]?\s+(?:[nsew]\s+)?([a-z0-9]+)/.exec(t[0] ?? '')?.[1];
  if (number && streetWord && !street.includes(streetWord)) return false;
  // The town is the part before "ST 12345" (or the last part when only "town, ST" was typed).
  const town = t.length >= 3 ? t[t.length - 2] : t.length === 2 && /^[a-z]{2}( \d{5})?$/.test(t[1]) ? t[0] : t[1];
  return !town || g.includes(`, ${town},`) || g.startsWith(`${town},`);
}

const cache = new Map();
async function lookup(text) {
  const query = /\b(usa|united states)\s*$/i.test(text) ? text : `${text}, USA`;
  if (cache.has(query)) return cache.get(query);
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GOOGLE_KEY,
      'X-Goog-FieldMask': 'places.location,places.formattedAddress',
    },
    body: JSON.stringify({ textQuery: query, regionCode: 'us', pageSize: 1 }),
  });
  if (!res.ok) throw new Error(`Google: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const place = (await res.json()).places?.[0];
  const loc = place?.location;
  const found =
    loc && Number.isFinite(loc.latitude) && Number.isFinite(loc.longitude)
      ? {
          latitude: Math.round(loc.latitude * 1e7) / 1e7,
          longitude: Math.round(loc.longitude * 1e7) / 1e7,
          address: place.formattedAddress ?? '',
        }
      : null;
  cache.set(query, found);
  return found;
}

let found = 0;
let skipped = 0;
let missing = 0;
let unsure = 0;
for (const t of TABLES) {
  const rows = await db(`${t.table}?select=${t.select}&${t.lat}=is.null${t.extra ?? ''}`);
  console.log(`\n== ${t.table}: ${rows.length} without a point`);
  for (const row of rows) {
    const text = t.text(row);
    if (!lookable(text)) {
      skipped += 1;
      console.log(`  skip  ${row.id}  "${text ?? ''}" (no town: pick the address again in the app)`);
      continue;
    }
    const hit = await lookup(text);
    if (!hit) {
      missing += 1;
      console.log(`  none  ${row.id}  "${text}"`);
      continue;
    }
    if (!sameAddress(text, hit.address)) {
      unsure += 1;
      console.log(`  check ${row.id}  "${text}" -> "${hit.address}" (not the same place: pick the address again in the app)`);
      continue;
    }
    found += 1;
    console.log(`  ok    ${row.id}  "${text}" -> "${hit.address}" (${hit.latitude}, ${hit.longitude})`);
    if (APPLY) {
      await db(`${t.table}?id=eq.${row.id}&${t.lat}=is.null`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ [t.lat]: hit.latitude, [t.lng]: hit.longitude }),
      });
    }
  }
}

console.log(`\n${found} found, ${unsure} not the same place, ${missing} not found by Google, ${skipped} skipped (no town).`);
console.log(APPLY ? 'Points saved.' : 'Dry run: nothing saved. Check the list, then run again with --apply.');
