import { describe, expect, it } from 'vitest';

import { operatorSelectOptions } from '@/features/orders/operator-options';

const ACTIVE = [
  { id: 'a', name: 'Sam Cole', phone: '(207) 555-0101' },
  { id: 'b', name: 'Sam Cole', phone: '' },
];

describe('operatorSelectOptions', () => {
  it('goes by id, so two operators with the same name stay apart', () => {
    expect(operatorSelectOptions(ACTIVE).map((o) => o.value)).toEqual(['a', 'b']);
  });

  it('keeps the operator already on the job when they are no longer active', () => {
    const options = operatorSelectOptions(ACTIVE, { id: 'gone', name: 'Rob Black' });
    expect(options.at(-1)).toEqual({ value: 'gone', label: 'Rob Black', badge: 'Inactive' });
  });

  it('does not list an active operator twice', () => {
    expect(operatorSelectOptions(ACTIVE, { id: 'a', name: 'Sam Cole' })).toHaveLength(2);
  });
});
