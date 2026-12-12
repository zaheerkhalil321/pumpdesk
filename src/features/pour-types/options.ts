import type { SelectOption } from '@/components/ui/app-select';
import { inactiveSelectOption } from '@/features/lists/options';
import type { OrderFormPourType } from '@/features/pour-types/types';

/**
 * The pour type dropdown on the order forms: active pour types first (favorites on top, then the saved
 * order), then the inactive ones greyed out and not clickable, so dispatch can see they exist but not book
 * them. An order already saved with a pour type that is not in the list keeps it as the first option.
 */
export function pourTypeSelectOptions(pourTypes: readonly OrderFormPourType[], saved?: string | null): SelectOption[] {
  const active = pourTypes.filter((p) => p.isActive);
  const ordered = [...active.filter((p) => p.isFavorite), ...active.filter((p) => !p.isFavorite)];
  const inactive = pourTypes.filter((p) => !p.isActive);

  const options: SelectOption[] = [
    ...ordered.map((p) => ({ value: p.name, label: p.name })),
    ...inactive.map((p) => inactiveSelectOption(p.name, p.name)),
  ];

  const name = saved?.trim();
  if (name && !pourTypes.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    options.unshift({ value: name, label: name });
  }
  return options;
}
