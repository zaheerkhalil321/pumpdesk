import { describe, expect, it } from 'vitest';

import { isPipeFill, pourTypeSelectOptions } from '@/features/pour-types/options';
import type { OrderFormPourType } from '@/features/pour-types/types';

const pourType = (name: string, extra: Partial<OrderFormPourType> = {}): OrderFormPourType => ({
  id: name,
  name,
  isActive: true,
  isFavorite: false,
  ...extra,
});

const LIST = [
  pourType('Foundation'),
  pourType('Footings', { isFavorite: true }),
  pourType('Columns', { isActive: false }),
  pourType('Driveway'),
  pourType('House slab', { isFavorite: true, isActive: false }),
];

describe('pourTypeSelectOptions', () => {
  it('lists active favorites first, then other active ones A to Z, then inactive ones at the end', () => {
    expect(pourTypeSelectOptions(LIST).map((o) => o.value)).toEqual([
      'Footings',
      'Driveway',
      'Foundation',
      'Columns',
      'House slab',
    ]);
  });

  it('marks favorites with a star', () => {
    const options = pourTypeSelectOptions(LIST);
    expect(options.find((o) => o.value === 'Footings')?.icon).toBeDefined();
    expect(options.find((o) => o.value === 'Driveway')?.icon).toBeUndefined();
  });

  it('greys out inactive ones: not clickable and marked Inactive', () => {
    const options = pourTypeSelectOptions(LIST);
    const columns = options.find((o) => o.value === 'Columns');
    expect(columns).toMatchObject({ disabled: true, badge: 'Inactive' });
    expect(options.find((o) => o.value === 'Foundation')?.disabled).toBeUndefined();
  });

  it('keeps a saved pour type that is no longer in the list as the first option', () => {
    expect(pourTypeSelectOptions(LIST, 'Grout')[0]).toEqual({ value: 'Grout', label: 'Grout' });
  });

  it('does not add a saved pour type twice, whatever its letters', () => {
    expect(pourTypeSelectOptions(LIST, 'columns')).toHaveLength(LIST.length);
    expect(pourTypeSelectOptions(LIST, 'Foundation')).toHaveLength(LIST.length);
  });

  it('adds nothing for an empty saved value', () => {
    expect(pourTypeSelectOptions(LIST, '  ')).toHaveLength(LIST.length);
  });
});

describe('isPipeFill', () => {
  it('is true for Pipe Fill in any letters, and nothing else', () => {
    expect(isPipeFill('Pipe Fill')).toBe(true);
    expect(isPipeFill(' pipe fill ')).toBe(true);
    expect(isPipeFill('Block Fill')).toBe(false);
    expect(isPipeFill(null)).toBe(false);
  });
});
