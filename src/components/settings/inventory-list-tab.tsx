'use client';

import { useState } from 'react';
import { Info } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { InventoryListDialog } from '@/components/settings/inventory-list-dialog';
import { ListToolbar, StatusFilter, type StatusFilterValue } from '@/components/settings/list-toolbar';
import { cn } from '@/lib/utils';
import type { InventoryItem } from '@/features/inventory/types';
import type { ListUseCounts } from '@/features/lists/types';

const KIND_LABEL = { length: 'Length', count: 'Count' } as const;
const EDIT_BUTTON_CLASS =
  'px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all cursor-pointer active:scale-95';

function StatusPill({ active, small }: { active: boolean; small?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-medium shrink-0',
        small ? 'px-2 py-0.5 text-[11px] font-semibold' : 'px-2.5 py-0.5 text-xs',
        active ? 'bg-brand text-white shadow-2xs' : 'bg-slate-200 text-slate-700',
      )}
    >
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

interface InventoryListTabProps {
  items: InventoryItem[];
  /** Owners and admins only: others see the list without add or edit. */
  canEdit: boolean;
  /** The add dialog is opened from the sub-tab bar's button too, so the page keeps its state. */
  addOpen: boolean;
  onAddOpenChange: (open: boolean) => void;
  /** How many orders use each item, by id. */
  useCounts: ListUseCounts;
}

/** Settings > Lists > Inventory: the equipment and supplies offered on the order form. */
export function InventoryListTab({ items, canEdit, addOpen, onAddOpenChange, useCounts }: InventoryListTabProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilterValue>('All');
  const [editing, setEditing] = useState<InventoryItem | null>(null);

  const query = search.trim().toLowerCase();
  const visible = items.filter(
    (item) =>
      item.name.toLowerCase().includes(query) &&
      (status === 'All' || (item.isActive ? 'Active' : 'Inactive') === status),
  );

  return (
    <div className="space-y-4">
      <ListToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search inventory"
        addLabel={canEdit ? 'Add item' : undefined}
        onAdd={() => onAddOpenChange(true)}
      >
        <StatusFilter value={status} onChange={setStatus} />
      </ListToolbar>

      <p className="text-xs text-slate-500 font-medium">
        {visible.length} item{visible.length !== 1 ? 's' : ''}
      </p>

      <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
        <div className="md:hidden divide-y divide-slate-100">
          {visible.map((item) => (
            <div key={item.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <span className="font-bold text-sm text-slate-900">{item.name}</span>
                <StatusPill active={item.isActive} small />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>
                  Type: <strong className="text-slate-800">{KIND_LABEL[item.quantityKind]}</strong>
                </span>
                {canEdit && (
                  <button type="button" onClick={() => setEditing(item)} className={EDIT_BUTTON_CLASS}>
                    Edit
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm min-w-[500px]">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/60 text-slate-500 font-semibold">
                <th className="py-3 px-4 sm:px-6">Name</th>
                <th className="py-3 px-4 sm:px-6">Type</th>
                <th className="py-3 px-4 sm:px-6">Status</th>
                {canEdit && <th className="py-3 px-4 sm:px-6 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4 sm:px-6 font-semibold text-slate-900">{item.name}</td>
                  <td className="py-3.5 px-4 sm:px-6 text-slate-600">{KIND_LABEL[item.quantityKind]}</td>
                  <td className="py-3.5 px-4 sm:px-6">
                    <StatusPill active={item.isActive} />
                  </td>
                  {canEdit && (
                    <td className="py-3.5 px-4 sm:px-6 text-right">
                      <button type="button" onClick={() => setEditing(item)} className={EDIT_BUTTON_CLASS}>
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {visible.length === 0 && <p className="p-6 text-center text-xs text-slate-500">No items match.</p>}

        <div className="p-4 bg-slate-50/70 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-600">
          <Info className="h-4 w-4 text-slate-400 shrink-0" />
          <span>Active items are offered under Equipment &amp; supplies when creating or editing an order.</span>
        </div>
      </div>

      <InventoryListDialog
        open={addOpen}
        onOpenChange={onAddOpenChange}
        item={null}
        onSaved={() => router.refresh()}
      />
      <InventoryListDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        item={editing}
        uses={editing ? (useCounts[editing.id] ?? 0) : 0}
        canDelete={canEdit}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}
