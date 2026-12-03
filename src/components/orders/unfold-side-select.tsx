'use client';

import { AppSelect } from '@/components/ui/app-select';
import { UNFOLD_SIDE_OPTIONS } from '@/features/orders/constants';
import type { UnfoldSide } from '@/features/orders/types';

interface UnfoldSideSelectProps {
  value: UnfoldSide | '';
  onChange: (value: UnfoldSide | '') => void;
  className?: string;
}

/** Which side of the truck the boom unfolds on. Optional, so it can be cleared again. */
export function UnfoldSideSelect({ value, onChange, className }: UnfoldSideSelectProps) {
  return (
    <AppSelect
      value={value}
      onChange={(next) => onChange(next === 'passenger' || next === 'driver' ? next : '')}
      options={[{ value: '', label: 'Not set' }, ...UNFOLD_SIDE_OPTIONS]}
      placeholder="Select side"
      className={className}
    />
  );
}
