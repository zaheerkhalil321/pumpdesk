/**
 * Loads Google's map script once, when the map page first needs it. Only the few parts the page uses are
 * typed here, so no package is needed.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GoogleMap {
  fitBounds(bounds: GoogleBounds, padding?: number): void;
  panTo(point: LatLng): void;
  panBy(x: number, y: number): void;
  addListener(event: 'click', listener: () => void): void;
  setCenter(point: LatLng): void;
  setZoom(zoom: number): void;
}

export interface GoogleBounds {
  extend(point: LatLng): GoogleBounds;
}

export interface GoogleMarker {
  map: GoogleMap | null;
  position: LatLng;
  zIndex: number | null;
}

export interface GoogleMapsApi {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMap;
  Marker: new (options: { map: GoogleMap; position: LatLng; content: HTMLElement }) => GoogleMarker;
  LatLngBounds: new () => GoogleBounds;
}

interface GoogleMapsNamespace {
  importLibrary(name: string): Promise<Record<string, unknown>>;
}

declare global {
  interface Window {
    google?: { maps: GoogleMapsNamespace };
    /** Google calls this when it refuses the key. */
    gm_authFailure?: () => void;
    pumpdeskMapsReady?: () => void;
  }
}

/**
 * A browser key: everyone can see it, so in Google Cloud lock it to this site's addresses and to the Maps
 * JavaScript API. Without one the page draws its own map from OpenStreetMap.
 */
export const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
/** The map style made in Google Cloud. Google's own test style works until there is one. */
export const GOOGLE_MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || 'DEMO_MAP_ID';

let loading: Promise<GoogleMapsApi> | null = null;

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    window.pumpdeskMapsReady = resolve;
    const script = document.createElement('script');
    const query = new URLSearchParams({ key: GOOGLE_MAPS_KEY, v: 'weekly', loading: 'async', callback: 'pumpdeskMapsReady' });
    script.src = `https://maps.googleapis.com/maps/api/js?${query}`;
    script.async = true;
    script.onerror = () => {
      script.remove();
      reject(new Error('Google Maps did not load'));
    };
    document.head.append(script);
  });
}

/** Google's map, ready to use. A failed load can be tried again. */
export function loadGoogleMaps(): Promise<GoogleMapsApi> {
  loading ??= (async () => {
    if (!window.google?.maps) await loadScript();
    const maps = window.google?.maps;
    if (!maps) throw new Error('Google Maps did not load');
    const [core, basics, marker] = await Promise.all([
      maps.importLibrary('core'),
      maps.importLibrary('maps'),
      maps.importLibrary('marker'),
    ]);
    return {
      Map: basics.Map,
      Marker: marker.AdvancedMarkerElement,
      LatLngBounds: core.LatLngBounds,
    } as GoogleMapsApi;
  })().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
