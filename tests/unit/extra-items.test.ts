import { describe, expect, it } from 'vitest';

import {
  formatExtraItem,
  rowsFromItems,
  rowsToItems,
  unitForKind,
  type ExtraItem,
} from '@/features/orders/extra-items';
import { parseExtraItems } from '@/features/orders/mappers';
import { bookOrderSchema } from '@/features/orders/schemas';

const ID = '3f2b8a52-6f0e-4d3e-9a64-0b0f5f6a1c11';

describe('parseExtraItems', () => {
  it('reads the new shape', () => {
    expect(parseExtraItems([{ itemId: ID, name: '4" Hose', quantity: 150, unit: 'ft' }])).toEqual([
      { itemId: ID, name: '4" Hose', quantity: 150, unit: 'ft' },
    ]);
  });

  it('reads the old shape as free text counted in pieces', () => {
    expect(parseExtraItems([{ name: 'Extra 10 ft hose', quantity: 2 }])).toEqual([
      { itemId: null, name: 'Extra 10 ft hose', quantity: 2, unit: 'count' },
    ]);
  });

  it('turns an unknown unit or a bad id into the safe value', () => {
    expect(parseExtraItems([{ itemId: 'nope', name: 'X', quantity: 1, unit: 'yards' }])).toEqual([
      { itemId: null, name: 'X', quantity: 1, unit: 'count' },
    ]);
  });

  it('drops anything that is not a line', () => {
    expect(parseExtraItems(null)).toEqual([]);
    expect(parseExtraItems({})).toEqual([]);
    expect(parseExtraItems([null, 'x', { name: 3, quantity: 1 }, { name: 'ok' }])).toEqual([]);
  });
});

describe('formatExtraItem', () => {
  const item = (over: Partial<ExtraItem>): ExtraItem => ({ itemId: null, name: 'Hose Saucers', quantity: 3, unit: 'count', ...over });

  it('shows a length with its unit', () => {
    expect(formatExtraItem(item({ name: '4" Hose', quantity: 150, unit: 'ft' }))).toBe('4" Hose — 150 ft');
    expect(formatExtraItem(item({ name: '4" Hose', quantity: 45.5, unit: 'm' }))).toBe('4" Hose — 45.5 m');
  });

  it('shows a count as a plain number', () => {
    expect(formatExtraItem(item({}))).toBe('Hose Saucers — 3');
  });
});

describe('order form rows', () => {
  it('starts with one empty row', () => {
    expect(rowsFromItems([])).toHaveLength(1);
  });

  it('round-trips the saved lines and drops empty rows', () => {
    const items: ExtraItem[] = [{ itemId: ID, name: '4" Hose', quantity: 150, unit: 'ft' }];
    expect(rowsToItems([...rowsFromItems(items), { itemId: null, name: '  ', quantity: '1', unit: 'count' }])).toEqual(items);
  });

  it('uses 1 when the quantity is empty', () => {
    expect(rowsToItems([{ itemId: null, name: 'Pipe', quantity: '', unit: 'ft' }])[0].quantity).toBe(1);
  });

  it('picks the unit from the item kind', () => {
    expect(unitForKind('count', 'ft')).toBe('count');
    expect(unitForKind('length', 'count')).toBe('ft');
    expect(unitForKind('length', 'm')).toBe('m');
  });
});

describe('order schema extra items', () => {
  const base = {
    customerId: ID,
    siteLabel: '24 Main St, Rockland',
    date: '2026-12-12',
    pourTime: '9:00 AM',
    arriveBy: '8:30 AM',
    estimatedFinish: '12:00 PM',
  };
  const parse = (extraItems: unknown) => bookOrderSchema.safeParse({ ...base, extraItems });

  it('accepts the new shape and the old one', () => {
    expect(parse([{ itemId: ID, name: '4" Hose', quantity: 150, unit: 'ft' }]).success).toBe(true);
    const old = parse([{ name: 'Hose', quantity: 2 }]);
    expect(old.success).toBe(true);
    expect(old.data?.extraItems?.[0]).toMatchObject({ unit: 'count' });
  });

  it('keeps counts whole and under 100', () => {
    expect(parse([{ name: 'Saucers', quantity: 1.5, unit: 'count' }]).success).toBe(false);
    expect(parse([{ name: 'Saucers', quantity: 101, unit: 'count' }]).success).toBe(false);
    expect(parse([{ name: 'Saucers', quantity: 0, unit: 'count' }]).success).toBe(false);
  });

  it('allows long lengths but not zero or absurd ones', () => {
    expect(parse([{ name: 'Hose', quantity: 2000, unit: 'ft' }]).success).toBe(true);
    expect(parse([{ name: 'Hose', quantity: 0, unit: 'm' }]).success).toBe(false);
    expect(parse([{ name: 'Hose', quantity: 2001, unit: 'm' }]).success).toBe(false);
  });

  it('refuses a bad unit', () => {
    expect(parse([{ name: 'Hose', quantity: 5, unit: 'yd' }]).success).toBe(false);
  });
});
