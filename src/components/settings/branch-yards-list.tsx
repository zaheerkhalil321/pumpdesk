'use client';

import { Home, MapPin, Pencil, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { YardItem } from '@/features/yards/types';
import { cn } from '@/lib/utils';

interface BranchYardsListProps {
  yards: YardItem[];
  onAdd?: () => void;
  onEdit: (yard: YardItem) => void;
  onSetActive: (yard: YardItem, isActive: boolean) => void;
}

/** The yards under one branch: where its operators start the day. */
export function BranchYardsList({ yards, onAdd, onEdit, onSetActive }: BranchYardsListProps) {
  return (
    <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50/60 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Yards {yards.length > 0 && `(${yards.length})`}
        </span>
        {onAdd && (
          <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs font-semibold text-brand" onClick={onAdd}>
            <Plus className="h-3.5 w-3.5" />
            Add yard
          </Button>
        )}
      </div>
      {yards.length === 0 ? (
        <p className="mt-1 text-xs text-slate-400">No yards yet.</p>
      ) : (
        <ul className="mt-1 divide-y divide-slate-100">
          {yards.map((yard) => (
            <li key={yard.id} className={cn('flex items-center gap-2 py-2', !yard.isActive && 'opacity-60')}>
              <Home className="h-3.5 w-3.5 shrink-0 text-brand" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-900">{yard.name}</p>
                <p className="flex items-center gap-1 truncate text-[11px] text-slate-500">
                  <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                  {yard.address}
                </p>
              </div>
              <Switch
                checked={yard.isActive}
                onCheckedChange={(next) => onSetActive(yard, next)}
                aria-label={`${yard.name} is active`}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                aria-label={`Edit ${yard.name}`}
                onClick={() => onEdit(yard)}
              >
                <Pencil className="h-3 w-3" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
