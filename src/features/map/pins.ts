import type { MapPin, MapTruck } from '@/features/map/types';

/** About 10 metres: trucks closer than this are at the same place. */
const SPOT_DIGITS = 4;

/** One pin per spot, so two trucks at the yard or on one job never hide each other. */
export function pinsOf(trucks: readonly MapTruck[]): MapPin[] {
  const pins = new Map<string, MapPin>();
  for (const truck of trucks) {
    if (!truck.coords) continue;
    const key = `${truck.coords.latitude.toFixed(SPOT_DIGITS)},${truck.coords.longitude.toFixed(SPOT_DIGITS)}`;
    const pin = pins.get(key);
    if (pin) pin.trucks.push(truck);
    else pins.set(key, { key, coords: truck.coords, trucks: [truck] });
  }
  return [...pins.values()];
}
