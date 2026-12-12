"use client";

import { Plus, X } from "lucide-react";

import { AppSelect, type SelectOption } from "@/components/ui/app-select";
import {
  EMPTY_EXTRA_ROW,
  unitForKind,
  type ExtraItemRow,
  type ExtraItemUnit,
} from "@/features/orders/extra-items";
import { inventoryItemOptions, keptItemValue } from "@/features/inventory/options";
import type { OrderFormInventoryItem, QuantityKind } from "@/features/inventory/types";

const MAX_ROWS = 20;
const UNIT_OPTIONS: SelectOption[] = [
  { value: "ft", label: "ft" },
  { value: "m", label: "m" },
];

interface EquipmentSuppliesCardProps {
  rows: ExtraItemRow[];
  onChange: (rows: ExtraItemRow[]) => void;
  /** The company's inventory items, active and inactive. */
  inventory: readonly OrderFormInventoryItem[];
}

/** "Equipment & supplies" on the order form: each row picks an item from the company's inventory list. */
export function EquipmentSuppliesCard({ rows, onChange, inventory }: EquipmentSuppliesCardProps) {
  const inventoryById = new Map(inventory.map((item) => [item.id, item]));

  const update = (index: number, change: Partial<ExtraItemRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  const optionsFor = (row: ExtraItemRow): SelectOption[] => inventoryItemOptions(inventory, row);

  const valueFor = (row: ExtraItemRow) => {
    if (row.itemId && inventoryById.has(row.itemId)) return row.itemId;
    return row.name.trim() ? keptItemValue(row) : "";
  };

  const kindFor = (row: ExtraItemRow): QuantityKind =>
    (row.itemId ? inventoryById.get(row.itemId)?.quantityKind : undefined) ?? (row.unit === "count" ? "count" : "length");

  const pick = (index: number, value: string) => {
    const item = inventoryById.get(value);
    // Inactive items can't be picked (their options are disabled); this is only a guard.
    if (item?.isActive) {
      update(index, { itemId: item.id, name: item.name, unit: unitForKind(item.quantityKind, rows[index].unit) });
    }
    // Choosing the kept row again changes nothing.
  };

  return (
    <div className="p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-4">
      <h2 className="text-sm font-bold text-slate-900 tracking-tight">Equipment & supplies</h2>

      <div className="space-y-3">
        {rows.map((row, index) => {
          const kind = kindFor(row);
          return (
            <div key={index} className="flex flex-wrap items-end gap-3">
              <div className="min-w-48 flex-1">
                {index === 0 && <label className="text-xs font-semibold text-slate-700 block mb-1">Item</label>}
                <AppSelect
                  value={valueFor(row)}
                  onChange={(value) => pick(index, value)}
                  options={optionsFor(row)}
                  placeholder="Select item"
                  className="h-9"
                />
              </div>

              <div>
                {index === 0 && (
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    {kind === "count" ? "Qty" : "Length"}
                  </label>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={kind === "count" ? 100 : 2000}
                    step={1}
                    value={row.quantity}
                    onChange={(e) => update(index, { quantity: e.target.value })}
                    aria-label={`${kind === "count" ? "Quantity" : "Length"} ${index + 1}`}
                    className="h-9 w-24 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-brand"
                  />
                  {kind === "count" ? (
                    <span className="text-xs font-medium text-slate-500">qty</span>
                  ) : (
                    <AppSelect
                      value={row.unit === "count" ? "ft" : row.unit}
                      onChange={(unit) => update(index, { unit: unit as ExtraItemUnit })}
                      options={UNIT_OPTIONS}
                      className="h-9 w-20"
                    />
                  )}
                </div>
              </div>

              <button
                type="button"
                aria-label={`Remove item ${index + 1}`}
                onClick={() => onChange(rows.length > 1 ? rows.filter((_, i) => i !== index) : [EMPTY_EXTRA_ROW])}
                className="h-9 w-9 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onChange(rows.length >= MAX_ROWS ? rows : [...rows, EMPTY_EXTRA_ROW])}
        className="text-xs text-brand font-semibold hover:underline cursor-pointer inline-flex items-center gap-1"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>Add item</span>
      </button>
    </div>
  );
}
