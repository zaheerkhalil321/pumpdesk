import type { Coords } from '@/features/places/coords';

/** Web map maths: the world as a square of pixels that doubles in size at every zoom level. */

export const TILE_SIZE = 256;
export const MIN_ZOOM = 4;
export const MAX_ZOOM = 17;

/** A place in the world's pixels at one zoom level. */
export interface WorldPoint {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface MapView {
  center: Coords;
  zoom: number;
}

export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

export function toWorld({ latitude, longitude }: Coords, zoom: number): WorldPoint {
  const world = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * world,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world,
  };
}

export function toCoords({ x, y }: WorldPoint, zoom: number): Coords {
  const world = TILE_SIZE * 2 ** zoom;
  return {
    latitude: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / world))) * 180) / Math.PI,
    longitude: (x / world) * 360 - 180,
  };
}

/** The point `dx`, `dy` pixels right of and below `from`. */
export function shifted(from: Coords, dx: number, dy: number, zoom: number): Coords {
  const { x, y } = toWorld(from, zoom);
  return toCoords({ x: x + dx, y: y + dy }, zoom);
}

/** The closest view, no closer than `maxZoom`, that shows every point with `padding` pixels to spare. */
export function viewOf(points: readonly Coords[], size: Size, padding: number, maxZoom: number): MapView | null {
  if (points.length === 0) return null;
  const flat = points.map((point) => toWorld(point, 0));
  const [xs, ys] = [flat.map((p) => p.x), flat.map((p) => p.y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = Math.min(
    Math.max(1, size.width - padding * 2) / Math.max(right - left, 1e-9),
    Math.max(1, size.height - padding * 2) / Math.max(bottom - top, 1e-9),
  );
  return {
    center: toCoords({ x: (left + right) / 2, y: (top + bottom) / 2 }, 0),
    zoom: clampZoom(Math.min(maxZoom, Math.floor(Math.log2(room)))),
  };
}

export interface Tile {
  key: string;
  url: string;
  x: number;
  y: number;
}

/** The OpenStreetMap squares that cover the view, placed from its top left corner. */
export function tilesOf({ center, zoom }: MapView, { width, height }: Size): Tile[] {
  const middle = toWorld(center, zoom);
  const [left, top] = [Math.round(middle.x - width / 2), Math.round(middle.y - height / 2)];
  const count = 2 ** zoom;
  const tiles: Tile[] = [];
  for (let row = Math.floor(top / TILE_SIZE); row * TILE_SIZE < top + height; row++) {
    if (row < 0 || row >= count) continue;
    for (let col = Math.floor(left / TILE_SIZE); col * TILE_SIZE < left + width; col++) {
      const around = ((col % count) + count) % count;
      tiles.push({
        key: `${zoom}/${col}/${row}`,
        url: `https://tile.openstreetmap.org/${zoom}/${around}/${row}.png`,
        x: col * TILE_SIZE - left,
        y: row * TILE_SIZE - top,
      });
    }
  }
  return tiles;
}
