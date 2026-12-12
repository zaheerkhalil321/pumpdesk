/** How an item is counted on an order: a length (feet or meters) or a plain count. */
export type QuantityKind = 'length' | 'count';

export interface InventoryItem {
  id: string;
  name: string;
  quantityKind: QuantityKind;
  isActive: boolean;
}

/** What the order form needs to offer an item. */
export interface OrderFormInventoryItem {
  id: string;
  name: string;
  quantityKind: QuantityKind;
  /** Inactive items are listed last, faded, and can't be picked; an order that already has one keeps it. */
  isActive: boolean;
}
