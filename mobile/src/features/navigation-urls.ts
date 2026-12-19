import type { Place } from '@/api/types';

export type NavigationApp = 'apple' | 'google' | 'waze';
export type NavigationAppChoice = 'ask' | NavigationApp;
export type MapsPlatform = 'ios' | 'android' | 'other';

export type Destination =
  | { kind: 'coords'; lat: number; lng: number }
  | { kind: 'address'; text: string };

/** One URL to try first (the app) and one that works without the app installed. */
export interface MapsLink {
  native: string;
  web: string;
}

const isCoord = (n: number | null | undefined): n is number =>
  typeof n === 'number' && Number.isFinite(n);

const clean = (s: string | null | undefined) => (s ?? '').trim();

/** Whether the place has an exact map point (both numbers, in range). */
export function hasCoordinates(place: Pick<Place, 'lat' | 'lng'>): boolean {
  return (
    isCoord(place.lat) &&
    isCoord(place.lng) &&
    Math.abs(place.lat) <= 90 &&
    Math.abs(place.lng) <= 180
  );
}

/**
 * Where to send the operator. Exact coordinates win; otherwise a clean
 * "street, town" (no yard/company name), or the street alone (a yard's full typed address); otherwise the
 * full label.
 */
/**
 * Whether a maps app can be sent to the place: an exact map point, or a street address the maps app can
 * look up (a yard has only its typed address). A bare name or state is not enough.
 */
export function canNavigate(place: Pick<Place, 'street' | 'lat' | 'lng'>): boolean {
  return hasCoordinates(place) || clean(place.street).length > 0;
}

export function getDestination(place: Pick<Place, 'label' | 'street' | 'town' | 'lat' | 'lng'>): Destination {
  if (isCoord(place.lat) && isCoord(place.lng)) {
    return { kind: 'coords', lat: place.lat, lng: place.lng };
  }
  const street = clean(place.street);
  const town = clean(place.town);
  if (street && town) return { kind: 'address', text: withCountry(`${street}, ${town}`) };
  if (street) return { kind: 'address', text: withCountry(street) };
  return { kind: 'address', text: withCountry(clean(place.label)) };
}

/**
 * Every job and shop is in the US. Without the country a maps app searches near the phone, so
 * "142 Main St, Warren, ME" could open a town of a similar name abroad.
 */
function withCountry(text: string): string {
  if (!text || /\b(USA|United States)\s*$/i.test(text)) return text;
  return `${text}, USA`;
}

/** Value for a daddr / destination / q parameter. Commas in coordinates stay readable. */
function param(dest: Destination): string {
  return dest.kind === 'coords' ? `${dest.lat},${dest.lng}` : encodeURIComponent(dest.text);
}

export function appleMapsLink(dest: Destination): MapsLink {
  const url = `maps://?daddr=${param(dest)}`;
  return { native: url, web: `https://maps.apple.com/?daddr=${param(dest)}` };
}

export function googleMapsLink(dest: Destination): MapsLink {
  const d = param(dest);
  return {
    native: `comgooglemaps://?daddr=${d}&directionsmode=driving`,
    web: `https://www.google.com/maps/dir/?api=1&destination=${d}`,
  };
}

export function wazeLink(dest: Destination): MapsLink {
  const q = dest.kind === 'coords' ? `ll=${param(dest)}` : `q=${param(dest)}`;
  return {
    native: `waze://?${q}&navigate=yes`,
    web: `https://waze.com/ul?${q}&navigate=yes`,
  };
}

/** The phone's default maps app: Apple Maps on iOS, a `geo:` intent on Android. */
export function defaultMapsLink(dest: Destination, platform: MapsPlatform): MapsLink {
  const d = param(dest);
  const web = `https://www.google.com/maps/dir/?api=1&destination=${d}`;
  if (platform === 'ios') return { native: `maps://?daddr=${d}`, web };
  if (platform === 'android') return { native: `geo:0,0?q=${d}`, web };
  return { native: web, web };
}

export function buildMapsLink(
  dest: Destination,
  app: NavigationAppChoice,
  platform: MapsPlatform
): MapsLink {
  if (app === 'apple' && platform === 'ios') return appleMapsLink(dest);
  if (app === 'google') return googleMapsLink(dest);
  if (app === 'waze') return wazeLink(dest);
  return defaultMapsLink(dest, platform);
}

export const NAVIGATION_APP_OPTIONS: { value: NavigationAppChoice; label: string }[] = [
  { value: 'ask', label: 'Ask each time' },
  { value: 'apple', label: 'Apple Maps' },
  { value: 'google', label: 'Google Maps' },
  { value: 'waze', label: 'Waze' },
];

/** Apple Maps only exists on iOS. */
export function availableNavigationApps(platform: MapsPlatform) {
  return NAVIGATION_APP_OPTIONS.filter((o) => o.value !== 'apple' || platform === 'ios');
}

export function isNavigationAppChoice(value: unknown): value is NavigationAppChoice {
  return value === 'ask' || value === 'apple' || value === 'google' || value === 'waze';
}
