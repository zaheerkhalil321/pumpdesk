import { describe, expect, it } from 'vitest';

import { formatVolume, formatVolumeShort } from '@/features/company/volume';

describe('formatVolumeShort', () => {
  it('uses yd for yards and m³ for meters', () => {
    expect(formatVolumeShort(45, 'yards')).toBe('45 yd');
    expect(formatVolumeShort(30, 'meters')).toBe('30 m³');
  });

  it('leaves the long form alone', () => {
    expect(formatVolume(1, 'yards')).toBe('1 yard');
    expect(formatVolume(45, 'yards')).toBe('45 yards');
  });
});
