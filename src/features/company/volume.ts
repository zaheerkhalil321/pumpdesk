import { z } from 'zod';

/** How the company measures concrete: Settings > Company > Pour volume unit. */
export const VOLUME_UNITS = ['yards', 'meters'] as const;
export type VolumeUnit = (typeof VOLUME_UNITS)[number];

export const DEFAULT_VOLUME_UNIT: VolumeUnit = 'yards';

export const volumeUnitSchema = z.object({ unit: z.enum(VOLUME_UNITS) });

/** A saved value, or the default when it is missing or unknown. */
export function toVolumeUnit(value: string | null | undefined): VolumeUnit {
  return VOLUME_UNITS.find((unit) => unit === value) ?? DEFAULT_VOLUME_UNIT;
}

/** The word shown after a number: "yards" or "meters". */
export function volumeUnitLabel(unit: VolumeUnit): string {
  return unit;
}

/** "80 yards", "1 yard", "12.5 meters". */
export function formatVolume(amount: number, unit: VolumeUnit): string {
  const singular = unit === 'yards' ? 'yard' : 'meter';
  return `${amount} ${amount === 1 ? singular : unit}`;
}

/** The short form for tight spaces such as a week view card: "45 yd", "30 m³". */
export function formatVolumeShort(amount: number, unit: VolumeUnit): string {
  return `${amount} ${unit === 'yards' ? 'yd' : 'm³'}`;
}
