import type { TruckPlace } from '@/components/schedule/truck-place';
import type { Coords } from '@/features/places/coords';

/** One truck in the map page's list, with a pin when its place is known. */
export interface MapTruck {
  pumpId: string;
  /** e.g. "01 · 34M". */
  name: string;
  /** Make and model, e.g. "Putzmeister 34Z". */
  model: string;
  /** Where it is, from its operator's steps. Null before the first step of the day. */
  place: TruckPlace | null;
  /** The yard or job site it is at, or is driving to. Null when that is not known, or it has left the site. */
  coords: Coords | null;
  /** The job that says where it is. Null before the first step of the day. */
  job: { customerName: string; operator: string | null; pourTime: string; volume: number } | null;
}

/** Trucks at the same spot share one pin. */
export interface MapPin {
  key: string;
  coords: Coords;
  trucks: MapTruck[];
}
