import type { SelectOption } from '@/components/ui/app-select';

/**
 * How a turned-off list item (supplier, pour type, inventory item) shows in an order form dropdown: at the end,
 * faded, with an "Inactive" badge, and not clickable. Dispatch can see it exists but can't book it.
 */
export const INACTIVE_BADGE = 'Inactive';
export const INACTIVE_BADGE_CLASS = 'bg-muted text-muted-foreground border border-border';

export function inactiveSelectOption(value: string, label: string): SelectOption {
  return { value, label, badge: INACTIVE_BADGE, badgeClassName: INACTIVE_BADGE_CLASS, disabled: true };
}
