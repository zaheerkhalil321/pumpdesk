'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppSelect } from '@/components/ui/app-select';
import { useRouter } from 'next/navigation';
import { SupplierDialog } from '@/components/settings/supplier-dialog';
import type { SupplierItem } from '@/features/suppliers/types';
import { AddListButton, ListToolbar, StatusFilter } from '@/components/settings/list-toolbar';
import { InventoryListTab } from '@/components/settings/inventory-list-tab';
import type { InventoryItem } from '@/features/inventory/types';
import { PourTypesListTab } from '@/components/settings/pour-types-list-tab';
import type { PourType } from '@/features/pour-types/types';
import { TagsListTab } from '@/components/settings/tags-list-tab';
import type { Tag } from '@/features/tags/types';
import type { ListKind, ListUseCounts } from '@/features/lists/types';

interface ListsSettingsTabProps {
  suppliers: SupplierItem[];
  inventory: InventoryItem[];
  pourTypes: PourType[];
  tags: Tag[];
  /** How many orders use each item of each list; an item on no order can be deleted. */
  useCounts: Record<ListKind, ListUseCounts>;
  /** Owners and admins only: add and edit pour types, tags and inventory, and delete unused items. */
  canEditLists: boolean;
}

export function ListsSettingsTab({ suppliers, inventory, pourTypes, tags, useCounts, canEditLists }: ListsSettingsTabProps) {
  const router = useRouter();

  const [activeSubTab, setActiveSubTab] = useState<'suppliers' | 'pourTypes' | 'tags' | 'inventory'>('suppliers');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [isAddInventoryOpen, setIsAddInventoryOpen] = useState(false);

  const navRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const handleSubTabChange = (
    tabId: 'suppliers' | 'pourTypes' | 'tags' | 'inventory'
  ) => {
    setActiveSubTab(tabId);
    setSearchQuery('');
  };

  useEffect(() => {
    const nav = navRef.current;
    const button = tabRefs.current[activeSubTab];
    if (nav && button) {
      const buttonRect = button.getBoundingClientRect();
      const navRect = nav.getBoundingClientRect();
      const buttonCenter = buttonRect.left + buttonRect.width / 2;
      const navCenter = navRect.left + navRect.width / 2;
      nav.scrollBy({
        left: buttonCenter - navCenter,
        behavior: 'smooth',
      });
    }
  }, [activeSubTab]);

  // Supplier Modals
  const [isAddSupplierOpen, setIsAddSupplierOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(null);

  // Pour Type Modals
  const [isAddPourOpen, setIsAddPourOpen] = useState(false);

  const [isAddTagOpen, setIsAddTagOpen] = useState(false);

  // Filters
  const filteredSuppliers = suppliers.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.phone.includes(searchQuery);
    const matchesStatus =
      statusFilter === 'All' ? true : (s.isActive ? 'Active' : 'Inactive') === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* ── Sub-tabs Navigation Bar ── */}
      <div className="border-b border-slate-200/90 pb-0">
        <div className="flex items-center justify-between gap-4">
          <nav
            ref={navRef}
            className="flex space-x-6 sm:space-x-8 overflow-x-auto scrollbar-none scroll-smooth -mb-px py-1"
          >
            {[
              { id: 'suppliers' as const, label: 'Concrete suppliers' },
              { id: 'pourTypes' as const, label: 'Pour types' },
              { id: 'tags' as const, label: 'Tags' },
              { id: 'inventory' as const, label: 'Inventory' },
            ].map((tab) => {
              const isActive = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  onClick={() => handleSubTabChange(tab.id)}
                  className={cn(
                    'pb-1.5 pt-1 text-xs sm:text-sm font-semibold transition-colors relative cursor-pointer shrink-0 whitespace-nowrap',
                    isActive
                      ? 'text-brand'
                      : 'text-slate-500 hover:text-slate-900'
                  )}
                >
                  {tab.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand rounded-full transition-all" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Desktop/Tablet Action Button */}
          {activeSubTab === 'suppliers' && <AddListButton label="Add supplier" onClick={() => setIsAddSupplierOpen(true)} />}
          {activeSubTab === 'pourTypes' && canEditLists && (
            <AddListButton label="Add pour type" onClick={() => setIsAddPourOpen(true)} />
          )}
          {activeSubTab === 'tags' && canEditLists && <AddListButton label="Add tag" onClick={() => setIsAddTagOpen(true)} />}
          {activeSubTab === 'inventory' && canEditLists && (
            <AddListButton label="Add item" onClick={() => setIsAddInventoryOpen(true)} />
          )}
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────── */}
      {/* SUBTAB 1: CONCRETE SUPPLIERS (matches settings-lists 1.png)*/}
      {/* ────────────────────────────────────────────────────────── */}
      {activeSubTab === 'suppliers' && (
        <div className="space-y-4">
          <ListToolbar
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search suppliers"
            addLabel="Add supplier"
            onAdd={() => setIsAddSupplierOpen(true)}
          >
            <StatusFilter value={statusFilter} onChange={setStatusFilter} />
          </ListToolbar>

          <p className="text-xs text-slate-500 font-medium">
            {filteredSuppliers.length} supplier{filteredSuppliers.length !== 1 ? 's' : ''}
          </p>

          <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
            {/* Mobile / Tablet Card View */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredSuppliers.map((supplier) => (
                <div
                  key={supplier.id}
                  onClick={() => setEditingSupplier(supplier)}
                  className="p-4 hover:bg-slate-50/70 transition-colors cursor-pointer space-y-2.5 active:scale-[0.99]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      {supplier.name}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0',
                        supplier.isActive
                          ? 'bg-brand text-white shadow-2xs'
                          : 'bg-slate-200 text-slate-700'
                      )}
                    >
                      {supplier.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div><span className="text-slate-400">Phone:</span> {supplier.phone || '-'}</div>
                    <div className="truncate"><span className="text-slate-400">Email:</span> {supplier.email || '-'}</div>
                  </div>

                  <div className="pt-1 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingSupplier(supplier);
                      }}
                      className="px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all cursor-pointer active:scale-95"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm min-w-[620px]">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/60 text-slate-500 font-semibold">
                    <th className="py-3 px-4 sm:px-6">Supplier</th>
                    <th className="py-3 px-4 sm:px-6">Dispatch phone</th>
                    <th className="py-3 px-4 sm:px-6">Email</th>
                    <th className="py-3 px-4 sm:px-6">Status</th>
                    <th className="py-3 px-4 sm:px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSuppliers.map((supplier) => (
                    <tr
                      key={supplier.id}
                      onClick={() => setEditingSupplier(supplier)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4 sm:px-6 font-semibold text-slate-900 group-hover:text-brand transition-colors">
                        {supplier.name}
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-slate-600">
                        {supplier.phone || '-'}
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-slate-600">
                        {supplier.email || '-'}
                      </td>
                      <td className="py-3.5 px-4 sm:px-6">
                        <span
                          className={cn(
                            'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
                            supplier.isActive
                              ? 'bg-brand text-white shadow-2xs'
                              : 'bg-slate-200 text-slate-700'
                          )}
                        >
                          {supplier.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingSupplier(supplier);
                          }}
                          className="px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-all cursor-pointer active:scale-95"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-slate-600">
                <Info className="h-4 w-4 text-slate-400 shrink-0" />
                <span>Suppliers are available when creating or editing an order.</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500 font-medium">Show:</span>
                <AppSelect
                  defaultValue="All suppliers"
                  options={[
                    { value: 'All suppliers', label: 'All suppliers' },
                    { value: 'Active suppliers', label: 'Active suppliers' },
                  ]}
                  className="w-36 h-8 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'pourTypes' && (
        <PourTypesListTab
          pourTypes={pourTypes}
          canEdit={canEditLists}
          addOpen={isAddPourOpen}
          onAddOpenChange={setIsAddPourOpen}
          useCounts={useCounts.pour_type}
        />
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* SUBTAB 3: TAGS (matches tags 1.png)                        */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeSubTab === 'tags' && (
        <TagsListTab
          tags={tags}
          canEdit={canEditLists}
          addOpen={isAddTagOpen}
          onAddOpenChange={setIsAddTagOpen}
          useCounts={useCounts.tag}
        />
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* SUBTAB 4: INVENTORY                                        */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeSubTab === 'inventory' && (
        <InventoryListTab
          items={inventory}
          canEdit={canEditLists}
          addOpen={isAddInventoryOpen}
          onAddOpenChange={setIsAddInventoryOpen}
          useCounts={useCounts.inventory}
        />
      )}

      {/* ── MODALS: Supplier, Pour Type, Tag ── */}
      <SupplierDialog
        open={isAddSupplierOpen}
        onOpenChange={setIsAddSupplierOpen}
        supplier={null}
        onSaved={() => router.refresh()}
      />
      <SupplierDialog
        open={editingSupplier !== null}
        onOpenChange={(open) => !open && setEditingSupplier(null)}
        supplier={editingSupplier}
        uses={editingSupplier ? (useCounts.supplier[editingSupplier.id] ?? 0) : 0}
        canDelete={canEditLists}
        onSaved={() => router.refresh()}
      />

    </div>
  );
}
