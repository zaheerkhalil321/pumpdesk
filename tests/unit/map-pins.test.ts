import { describe, expect, it } from 'vitest';

import { pinsOf } from '@/features/map/pins';
import type { MapTruck } from '@/features/map/types';

const truck = (pumpId: string, coords: MapTruck['coords']): MapTruck => ({ pumpId, name: pumpId, model: '', place: null, coords, job: null });
const yard = { latitude: 44.12171, longitude: -69.25143 };

describe('pinsOf', () => {
  it('leaves out trucks without a place', () => {
    expect(pinsOf([truck('01', null)])).toEqual([]);
  });

  it('puts trucks at the same spot on one pin, and others on their own', () => {
    const pins = pinsOf([
      truck('01', yard),
      truck('02', { latitude: 44.1019, longitude: -69.1076 }),
      truck('03', { latitude: 44.12169, longitude: -69.25141 }),
    ]);
    expect(pins.map((pin) => pin.trucks.map((t) => t.pumpId))).toEqual([['01', '03'], ['02']]);
  });
});
