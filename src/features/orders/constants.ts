/** Common pour types. These move to Settings > Lists once that is saved in the database. */
export const POUR_TYPE_OPTIONS = [
  'Foundation',
  'Footings',
  'House slab',
  'Slab on grade',
  'Cast-in-place wall',
  'ICF wall',
  'Commercial deck',
  'Columns',
  'Driveway',
].map((label) => ({ value: label, label }));

/** Pour and arrival times offered in the order forms. */
export const STANDARD_TIMES = [
  '5:00 AM', '5:30 AM', '6:00 AM', '6:30 AM', '7:00 AM', '7:30 AM',
  '8:00 AM', '8:30 AM', '9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM',
  '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM', '1:00 PM', '1:30 PM',
  '2:00 PM', '2:30 PM', '3:00 PM', '3:30 PM', '4:00 PM', '4:30 PM',
  '5:00 PM', '5:30 PM', '6:00 PM',
];

/** Which side of the truck the boom unfolds on. Optional on an order. */
export const UNFOLD_SIDE_OPTIONS = [
  { value: 'passenger', label: 'Passenger side' },
  { value: 'driver', label: 'Driver side' },
] as const;

/** "Passenger side", "Driver side", or '' when not set. */
export function unfoldSideLabel(side: string | null | undefined): string {
  return UNFOLD_SIDE_OPTIONS.find((o) => o.value === side)?.label ?? '';
}

/**
 * The "No limit" row in the Maximum pump size picker. It clears the choice; it is not a saved value,
 * so an empty field shows the grey placeholder rather than looking picked.
 */
export const NO_MAX_PUMP_SIZE = '__no_limit__';
