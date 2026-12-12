import { describe, expect, it } from 'vitest';

import { inventoryItemOptions, keptItemValue } from '@/features/inventory/options';
import type { OrderFormInventoryItem } from '@/features/inventory/types';
import { findSupplier, supplierMatches } from '@/features/suppliers/options';
import type { OrderFormSupplier } from '@/features/suppliers/types';

const supplier = (name: string, isActive = true): OrderFormSupplier => ({ id: name, name, phone: '', isActive });
const item = (id: string, isActive = true): OrderFormInventoryItem => ({ id, name: id, quantityKind: 'length', isActive });

describe('supplierMatches', () => {
  const list = [supplier('Old Mix', false), supplier('Midcoast Ready Mix'), supplier('Bath Concrete')];

  it('lists active suppliers first and inactive ones last', () => {
    expect(supplierMatches(list, '').map((s) => s.name)).toEqual(['Midcoast Ready Mix', 'Bath Concrete', 'Old Mix']);
  });

  it('keeps the inactive one last when searching', () => {
    expect(supplierMatches(list, 'mix').map((s) => s.name)).toEqual(['Midcoast Ready Mix', 'Old Mix']);
  });

  it('finds a supplier by name whether it is active or not', () => {
    expect(findSupplier(list, ' old mix ')?.isActive).toBe(false);
    expect(findSupplier(list, 'nobody')).toBeUndefined();
  });
});

describe('inventoryItemOptions', () => {
  const inventory = [item('Saucers', false), item('5" Hose'), item('3" Pipe')];

  it('puts inactive items at the end, disabled, with a badge', () => {
    const options = inventoryItemOptions(inventory, { itemId: null, name: '' });
    expect(options.map((o) => o.label)).toEqual(['5" Hose', '3" Pipe', 'Saucers']);
    expect(options[2]).toMatchObject({ disabled: true, badge: 'Inactive' });
    expect(options[0].disabled).toBeUndefined();
  });

  it('a row with an inactive item points at that item, not a kept copy', () => {
    const options = inventoryItemOptions(inventory, { itemId: 'Saucers', name: 'Saucers' });
    expect(options.some((o) => o.value === keptItemValue({ itemId: 'Saucers', name: 'Saucers' }))).toBe(false);
  });

  it('keeps a typed item that is not in the list as the first option', () => {
    const options = inventoryItemOptions(inventory, { itemId: null, name: 'Tremie' });
    expect(options[0]).toEqual({ value: 'kept:Tremie', label: 'Tremie' });
  });
});
