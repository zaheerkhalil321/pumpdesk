'use client';

import { useState, useTransition } from 'react';
import { Info, Star } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { PourTypeDialog } from '@/components/settings/pour-type-dialog';
import { ListToolbar, StatusFilter, type StatusFilterValue } from '@/components/settings/list-toolbar';
import { AppSelect } from '@/components/ui/app-select';
import { setPourTypeFavorite } from '@/features/pour-types/server/actions';
import type { ListUseCounts } from '@/features/lists/types';
import type { PourType } from '@/features/pour-types/types';
import { reportAction } from '@/lib/action-feedback';
import { cn } from '@/lib/utils';

type SortOrder = 'favorites' | 'alphabetical';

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

function FavoriteButton({
  pourType,
  canEdit,
  onToggle,
  large,
}: {
  pourType: PourType;
  canEdit: boolean;
  onToggle: (pourType: PourType) => void;
  large?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={!canEdit}
      onClick={() => onToggle(pourType)}
      className={cn(
        'p-1 rounded-md transition-colors inline-flex items-center justify-center shrink-0',
        canEdit ? 'hover:bg-slate-100 cursor-pointer' : 'cursor-default',
      )}
      title={pourType.isFavorite ? 'Unfavorite' : 'Favorite'}
      aria-label={pourType.isFavorite ? `Remove ${pourType.name} from favorites` : `Add ${pourType.name} to favorites`}
    >
      <Star
        className={cn(
          large ? 'h-4.5 w-4.5' : 'h-4 w-4',
          'transition-transform duration-150',
          pourType.isFavorite ? 'fill-brand text-brand scale-110' : 'text-slate-300',
          canEdit && !pourType.isFavorite && 'hover:text-slate-500',
        )}
      />
    </button>
  );
}

interface PourTypesListTabProps {
  pourTypes: PourType[];
  /** Owners and admins only: others see the list without add, edit or favorite. */
  canEdit: boolean;
  /** The add dialog is opened from the sub-tab bar's button too, so the page keeps its state. */
  addOpen: boolean;
  onAddOpenChange: (open: boolean) => void;
  /** How many orders use each item, by id. */
  useCounts: ListUseCounts;
}

/** Settings > Lists > Pour types: the pour types offered on the order forms, favorites listed first there. */
export function PourTypesListTab({ pourTypes, canEdit, addOpen, onAddOpenChange, useCounts }: PourTypesListTabProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilterValue>('All');
  const [sortOrder, setSortOrder] = useState<SortOrder>('favorites');
  const [editing, setEditing] = useState<PourType | null>(null);
  const [, startSaving] = useTransition();

  const query = search.trim().toLowerCase();
  const visible = pourTypes
    .filter(
      (p) => p.name.toLowerCase().includes(query) && (status === 'All' || (p.isActive ? 'Active' : 'Inactive') === status),
    )
    .sort((a, b) =>
      sortOrder === 'favorites' && a.isFavorite !== b.isFavorite ? (a.isFavorite ? -1 : 1) : a.name.localeCompare(b.name),
    );

  const toggleFavorite = (pourType: PourType) => {
    if (!canEdit) return;
    startSaving(async () => {
      const result = await setPourTypeFavorite({ id: pourType.id, isFavorite: !pourType.isFavorite });
      if (!reportAction(result, { entity: 'pour type', refresh: () => router.refresh() })) return;
      toast.success(pourType.isFavorite ? `Removed ${pourType.name} from favorites` : `Added ${pourType.name} to favorites`);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <ListToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search pour types"
        addLabel={canEdit ? 'Add pour type' : undefined}
        onAdd={() => onAddOpenChange(true)}
      >
        <StatusFilter value={status} onChange={setStatus} />
        <AppSelect
          value={sortOrder === 'favorites' ? 'Favorites first' : 'Alphabetical'}
          onChange={(val) => setSortOrder(val === 'Favorites first' ? 'favorites' : 'alphabetical')}
          options={[
            { value: 'Favorites first', label: 'Favorites first' },
            { value: 'Alphabetical', label: 'Alphabetical' },
          ]}
          className="w-full sm:w-40 h-10 rounded-xl text-xs sm:text-sm"
        />
      </ListToolbar>

      <p className="text-xs text-slate-500 font-medium">
        {visible.length} pour type{visible.length !== 1 ? 's' : ''}
      </p>

      <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
        <div className="md:hidden divide-y divide-slate-100">
          {visible.map((p) => (
            <div key={p.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FavoriteButton pourType={p} canEdit={canEdit} onToggle={toggleFavorite} />
                  <span className="font-bold text-sm text-slate-900 truncate">{p.name}</span>
                </div>
                <StatusPill active={p.isActive} small />
              </div>
              {canEdit && (
                <div className="pt-1 flex items-center justify-end">
                  <button type="button" onClick={() => setEditing(p)} className={EDIT_BUTTON_CLASS}>
                    Edit
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm min-w-[500px]">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/60 text-slate-500 font-semibold">
                <th className="py-3 px-4 sm:px-6 w-20 text-center">Favorite</th>
                <th className="py-3 px-4 sm:px-6">Pour type</th>
                <th className="py-3 px-4 sm:px-6">Status</th>
                {canEdit && <th className="py-3 px-4 sm:px-6 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4 sm:px-6 text-center">
                    <FavoriteButton pourType={p} canEdit={canEdit} onToggle={toggleFavorite} large />
                  </td>
                  <td className="py-3.5 px-4 sm:px-6 font-semibold text-slate-900">{p.name}</td>
                  <td className="py-3.5 px-4 sm:px-6">
                    <StatusPill active={p.isActive} />
                  </td>
                  {canEdit && (
                    <td className="py-3.5 px-4 sm:px-6 text-right">
                      <button type="button" onClick={() => setEditing(p)} className={EDIT_BUTTON_CLASS}>
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {visible.length === 0 && <p className="p-6 text-center text-xs text-slate-500">No pour types match.</p>}

        <div className="p-4 bg-slate-50/70 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-600">
          <Info className="h-4 w-4 text-slate-400 shrink-0" />
          <span>
            Favorites are listed first on the order form. Inactive types stay on past orders and show greyed out on new
            ones.
          </span>
        </div>
      </div>

      <PourTypeDialog open={addOpen} onOpenChange={onAddOpenChange} pourType={null} onSaved={() => router.refresh()} />
      <PourTypeDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        pourType={editing}
        uses={editing ? (useCounts[editing.id] ?? 0) : 0}
        canDelete={canEdit}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}
