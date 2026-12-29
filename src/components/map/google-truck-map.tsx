'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { TruckPin } from '@/components/map/truck-pin';
import type { MapPin } from '@/features/map/types';
import type { Coords } from '@/features/places/coords';
import { GOOGLE_MAP_ID, loadGoogleMaps, type GoogleMap, type GoogleMapsApi, type GoogleMarker, type LatLng } from '@/lib/google-maps';

const FIT_PADDING = 80;
/** A chosen truck sits this far below the middle, so its card has room above it. */
const CARD_ROOM = 70;
/** Close enough to see the streets around one truck. */
const ONE_TRUCK_ZOOM = 12;

const toLatLng = ({ latitude, longitude }: Coords): LatLng => ({ lat: latitude, lng: longitude });

interface GoogleTruckMapProps {
  pins: MapPin[];
  /** Shown when no truck has a pin yet. */
  home: Coords;
  selectedId: string | null;
  onSelect: (pumpId: string | null) => void;
  /** The script or the key did not work. */
  onFail: () => void;
}

/** Every truck on one Google map. The view fits all pins once, then stays where the dispatcher leaves it. */
export function GoogleTruckMap({ pins, home, selectedId, onSelect, onFail }: GoogleTruckMapProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<{ api: GoogleMapsApi; map: GoogleMap } | null>(null);
  const hasFitted = useRef(false);
  const onFailRef = useRef(onFail);
  const homeRef = useRef(home);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    let isGone = false;
    window.gm_authFailure = () => onFailRef.current();
    loadGoogleMaps()
      .then((api) => {
        if (isGone || !boxRef.current) return;
        const map = new api.Map(boxRef.current, {
          center: toLatLng(homeRef.current),
          zoom: 9,
          mapId: GOOGLE_MAP_ID,
          renderingType: 'RASTER',
          clickableIcons: false,
          streetViewControl: false,
          mapTypeControl: false,
          gestureHandling: 'greedy',
        });
        map.addListener('click', () => onSelectRef.current(null));
        setLoaded({ api, map });
      })
      .catch(() => !isGone && onFailRef.current());
    return () => {
      isGone = true;
    };
  }, []);

  useEffect(() => {
    if (!loaded || hasFitted.current || pins.length === 0) return;
    hasFitted.current = true;
    if (pins.length === 1) {
      loaded.map.setCenter(toLatLng(pins[0].coords));
      loaded.map.setZoom(ONE_TRUCK_ZOOM);
      return;
    }
    const bounds = new loaded.api.LatLngBounds();
    pins.forEach((pin) => bounds.extend(toLatLng(pin.coords)));
    loaded.map.fitBounds(bounds, FIT_PADDING);
  }, [loaded, pins]);

  // Only a new choice moves the map: fresh data must not pull it back from where the dispatcher is looking.
  const pinsRef = useRef(pins);
  useEffect(() => {
    pinsRef.current = pins;
  }, [pins]);
  useEffect(() => {
    const pin = selectedId && pinsRef.current.find((p) => p.trucks.some((t) => t.pumpId === selectedId));
    if (!loaded || !pin) return;
    loaded.map.panTo(toLatLng(pin.coords));
    loaded.map.panBy(0, -CARD_ROOM);
  }, [loaded, selectedId]);

  return (
    <>
      <div ref={boxRef} data-truck-map role="region" aria-label="Map of the trucks" className="h-full w-full" />
      {loaded &&
        pins.map((pin) => (
          <GoogleTruckMarker
            key={pin.key}
            api={loaded.api}
            map={loaded.map}
            pin={pin}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        ))}
    </>
  );
}

/** The element Google places. Clicks stop here, or Google would take one on a pin as a click on the empty map too. */
function makePinBox(): HTMLDivElement {
  const box = document.createElement('div');
  box.addEventListener('click', (event) => event.stopPropagation());
  return box;
}

interface GoogleTruckMarkerProps {
  api: GoogleMapsApi;
  map: GoogleMap;
  pin: MapPin;
  selectedId: string | null;
  onSelect: (pumpId: string | null) => void;
}

/** One pin. Google places the box on the map; React draws what is in it. */
function GoogleTruckMarker({ api, map, pin, selectedId, onSelect }: GoogleTruckMarkerProps) {
  const [box] = useState(makePinBox);
  const markerRef = useRef<GoogleMarker | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const { latitude, longitude } = pin.coords;
  const isChosen = pin.trucks.some((t) => t.pumpId === selectedId);

  useEffect(() => {
    const placed = new api.Marker({ map, position: { lat: latitude, lng: longitude }, content: box });
    markerRef.current = placed;
    return () => {
      placed.map = null;
    };
  }, [api, map, box, latitude, longitude]);

  // The pin being looked at comes in front, so no other pin covers its card.
  useEffect(() => {
    if (markerRef.current) markerRef.current.zIndex = isHovered ? 2 : isChosen ? 1 : 0;
  }, [isHovered, isChosen]);

  return createPortal(<TruckPin pin={pin} selectedId={selectedId} onSelect={onSelect} onHover={setIsHovered} />, box);
}
