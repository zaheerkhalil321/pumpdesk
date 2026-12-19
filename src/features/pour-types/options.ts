import { Star } from 'lucide-react';

import type { SelectOption } from '@/components/ui/app-select';
import { inactiveSelectOption } from '@/features/lists/options';
import type { OrderFormPourType } from '@/features/pour-types/types';

/**
 * The pour type dropdown on the order forms: active favorites on top with a small star, then the other
 * active ones, each group A to Z; then the inactive ones greyed out and not clickable, so dispatch can see
 * they exist but not book them. An order already saved with a pour type that is not in the list keeps it as the first option.
 */
export function pourTypeSelectOptions(pourTypes: readonly OrderFormPourType[], saved?: string | null): SelectOption[] {
  const byName = (a: OrderFormPourType, b: OrderFormPourType) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  const active = pourTypes.filter((p) => p.isActive);
  const favorites = active.filter((p) => p.isFavorite).sort(byName);
  const others = active.filter((p) => !p.isFavorite).sort(byName);
  const inactive = pourTypes.filter((p) => !p.isActive);

  const options: SelectOption[] = [
    ...favorites.map((p) => ({ value: p.name, label: p.name, icon: Star })),
    ...others.map((p) => ({ value: p.name, label: p.name })),
    ...inactive.map((p) => inactiveSelectOption(p.name, p.name)),
  ];

  const name = saved?.trim();
  if (name && !pourTypes.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    options.unshift({ value: name, label: name });
  }
  return options;
}

/** Pipe Fill is the one pour type that also needs a Pipe Fitting Size on the order. */
export const PIPE_FILL = 'Pipe Fill';

export function isPipeFill(pourType: string | null | undefined): boolean {
  return pourType?.trim().toLowerCase() === PIPE_FILL.toLowerCase();
}
