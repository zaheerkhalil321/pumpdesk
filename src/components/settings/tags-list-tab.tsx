'use client';

import { useState } from 'react';
import { Info } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { TagChip } from '@/components/settings/tag-chip';
import { TagDialog } from '@/components/settings/tag-dialog';
import { ListToolbar, StatusFilter, type StatusFilterValue } from '@/components/settings/list-toolbar';
import { describeTagTargets, type Tag } from '@/features/tags/types';
import type { ListUseCounts } from '@/features/lists/types';
import { cn } from '@/lib/utils';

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

interface TagsListTabProps {
  tags: Tag[];
  /** Owners and admins add and edit tags. Others only see the list. */
  canEdit: boolean;
  addOpen: boolean;
  onAddOpenChange: (open: boolean) => void;
  /** How many orders use each item, by id. */
  useCounts: ListUseCounts;
}

/** Settings > Lists > Tags: the company's colored labels, kept in the database. */
export function TagsListTab({ tags, canEdit, addOpen, onAddOpenChange, useCounts }: TagsListTabProps) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilterValue>('All');
  const [editing, setEditing] = useState<Tag | null>(null);

  const query = search.trim().toLowerCase();
  const visible = tags.filter(
    (t) =>
      (status === 'All' || t.isActive === (status === 'Active')) &&
      (!query || t.name.toLowerCase().includes(query) || describeTagTargets(t.appliesTo).toLowerCase().includes(query)),
  );
  const edit = (tag: Tag) => canEdit && setEditing(tag);

  return (
    <div className="space-y-4">
      <ListToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search tags"
        addLabel={canEdit ? 'Add tag' : undefined}
        onAdd={canEdit ? () => onAddOpenChange(true) : undefined}
      >
        <StatusFilter value={status} onChange={setStatus} />
      </ListToolbar>

      <p className="text-xs text-slate-500 font-medium">
        {visible.length} tag{visible.length !== 1 ? 's' : ''}
      </p>

      <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
        <div className="md:hidden divide-y divide-slate-100">
          {visible.map((tag) => (
            <div
              key={tag.id}
              onClick={() => edit(tag)}
              className={cn('p-4 space-y-2 transition-colors', canEdit && 'hover:bg-slate-50/70 cursor-pointer active:scale-[0.99]')}
            >
              <div className="flex items-start justify-between gap-2">
                <TagChip name={tag.name} color={tag.color} />
                <StatusPill active={tag.isActive} small />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>
                  Used on: <strong className="text-slate-800">{describeTagTargets(tag.appliesTo)}</strong>
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(tag);
                    }}
                    className={EDIT_BUTTON_CLASS}
                  >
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
                <th className="py-3 px-4 sm:px-6">Tag</th>
                <th className="py-3 px-4 sm:px-6">Used on</th>
                <th className="py-3 px-4 sm:px-6">Status</th>
                {canEdit && <th className="py-3 px-4 sm:px-6 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((tag) => (
                <tr
                  key={tag.id}
                  onClick={() => edit(tag)}
                  className={cn('transition-colors', canEdit && 'hover:bg-slate-50/70 cursor-pointer')}
                >
                  <td className="py-3.5 px-4 sm:px-6">
                    <TagChip name={tag.name} color={tag.color} />
                  </td>
                  <td className="py-3.5 px-4 sm:px-6 font-medium text-slate-700">{describeTagTargets(tag.appliesTo)}</td>
                  <td className="py-3.5 px-4 sm:px-6">
                    <StatusPill active={tag.isActive} />
                  </td>
                  {canEdit && (
                    <td className="py-3.5 px-4 sm:px-6 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditing(tag);
                        }}
                        className={EDIT_BUTTON_CLASS}
                      >
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {visible.length === 0 && <p className="p-6 text-center text-xs text-slate-500">No tags match.</p>}

        <div className="p-4 bg-slate-50/70 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-600">
          <Info className="h-4 w-4 text-slate-400 shrink-0" />
          <span>Tags help organize and filter your records. Turn a tag off instead of deleting it: it stays on records that already have it.</span>
        </div>
      </div>

      <TagDialog open={addOpen} onOpenChange={onAddOpenChange} tag={null} onSaved={() => router.refresh()} />
      <TagDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        tag={editing}
        uses={editing ? (useCounts[editing.id] ?? 0) : 0}
        canDelete={canEdit}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}
