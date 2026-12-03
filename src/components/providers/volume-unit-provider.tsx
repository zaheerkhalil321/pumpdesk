'use client';

import { createContext, useContext, type ReactNode } from 'react';

import { DEFAULT_VOLUME_UNIT, formatVolume, volumeUnitLabel, type VolumeUnit } from '@/features/company/volume';

const VolumeUnitContext = createContext<VolumeUnit>(DEFAULT_VOLUME_UNIT);

/** Shares the company's volume unit (yards or meters) with every screen in the app. */
export function VolumeUnitProvider({ unit, children }: { unit: VolumeUnit; children: ReactNode }) {
  return <VolumeUnitContext.Provider value={unit}>{children}</VolumeUnitContext.Provider>;
}

/** The company's volume unit, its label, and a formatter: `format(80)` gives "80 yards". */
export function useVolumeUnit() {
  const unit = useContext(VolumeUnitContext);
  return {
    unit,
    label: volumeUnitLabel(unit),
    format: (amount: number) => formatVolume(amount, unit),
  };
}
