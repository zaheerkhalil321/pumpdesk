import { describe, expect, it } from 'vitest';

import { MAX_ZOOM, shifted, tilesOf, toCoords, toWorld, viewOf } from '@/lib/web-mercator';

const rockland = { latitude: 44.1019, longitude: -69.1076 };
const warren = { latitude: 44.1217, longitude: -69.2514 };
const size = { width: 800, height: 600 };

describe('web map maths', () => {
  it('turns a place into pixels and back', () => {
    const back = toCoords(toWorld(rockland, 12), 12);
    expect(back.latitude).toBeCloseTo(rockland.latitude, 6);
    expect(back.longitude).toBeCloseTo(rockland.longitude, 6);
  });

  it('moves east and south for positive pixels', () => {
    const moved = shifted(rockland, 100, 100, 12);
    expect(moved.longitude).toBeGreaterThan(rockland.longitude);
    expect(moved.latitude).toBeLessThan(rockland.latitude);
  });

  it('fits every point inside the view with room to spare', () => {
    const view = viewOf([rockland, warren], size, 90, MAX_ZOOM);
    if (!view) throw new Error('no view');
    const middle = toWorld(view.center, view.zoom);
    for (const point of [rockland, warren].map((p) => toWorld(p, view.zoom))) {
      expect(Math.abs(point.x - middle.x)).toBeLessThanOrEqual(size.width / 2 - 90);
      expect(Math.abs(point.y - middle.y)).toBeLessThanOrEqual(size.height / 2 - 90);
    }
  });

  it('stays at the closest zoom allowed for one point, and has no view without points', () => {
    expect(viewOf([rockland], size, 90, 13)?.zoom).toBe(13);
    expect(viewOf([], size, 90, 13)).toBeNull();
  });

  it('covers the whole view with squares', () => {
    const tiles = tilesOf({ center: rockland, zoom: 12 }, size);
    expect(Math.min(...tiles.map((t) => t.x))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.x + 256))).toBeGreaterThanOrEqual(size.width);
    expect(Math.min(...tiles.map((t) => t.y))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.y + 256))).toBeGreaterThanOrEqual(size.height);
    expect(tiles[0].url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/12\/\d+\/\d+\.png$/);
  });
});
