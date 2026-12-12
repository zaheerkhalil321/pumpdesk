'use client';

import type { ReactNode } from 'react';
import { Plus, Search } from 'lucide-react';

import { AppSelect } from '@/components/ui/app-select';
import { cn } from '@/lib/utils';

export type StatusFilterValue = 'All' | 'Active' | 'Inactive';

const STATUS_OPTIONS = (['All', 'Active', 'Inactive'] as const).map((status) => ({
  value: `Status: ${status}`,
  label: `Status: ${status}`,
}));

const ADD_BUTTON_CLASS =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand hover:bg-brand-hover text-xs font-semibold text-white shadow-2xs transition-all cursor-pointer active:scale-95';

/** The add button at the right of the sub-tab bar (tablet and wider). Phones get the one beside the search box. */
export function AddListButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="hidden sm:flex items-center pb-2.5 shrink-0">
      <button type="button" onClick={onClick} className={ADD_BUTTON_CLASS}>
        <Plus className="h-3.5 w-3.5" />
        <span>{label}</span>
      </button>
    </div>
  );
}

/** The Status filter every list has. */
export function StatusFilter({
  value,
  onChange,
  className,
}: {
  value: StatusFilterValue;
  onChange: (value: StatusFilterValue) => void;
  className?: string;
}) {
  return (
    <AppSelect
      value={`Status: ${value}`}
      onChange={(next) => onChange(next.replace('Status: ', '') as StatusFilterValue)}
      options={STATUS_OPTIONS}
      className={cn('w-full sm:w-36 h-10 rounded-xl text-xs sm:text-sm', className)}
    />
  );
}

interface ListToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  /** "Search suppliers", "Search pour types", ... */
  searchPlaceholder: string;
  /** The add button shown beside the search box on phones. Leave out when the user cannot add. */
  addLabel?: string;
  onAdd?: () => void;
  /** Everything else (Status filter, sort) goes on the right. */
  children?: ReactNode;
}

/**
 * The row above every Settings > Lists table: search on the left, filters on the right. On a phone the search
 * takes its own full-width row and the filters wrap under it. One component for all four lists, so they match.
 */
export function ListToolbar({ searchValue, onSearchChange, searchPlaceholder, addLabel, onAdd, children }: ListToolbarProps) {
  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
      <div className="flex w-full items-center gap-2.5 sm:max-w-lg sm:flex-1">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200/90 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand shadow-2xs"
          />
        </div>
        {addLabel && onAdd && (
          <button type="button" onClick={onAdd} className={cn(ADD_BUTTON_CLASS, 'sm:hidden py-2.5 shrink-0')}>
            <Plus className="h-3.5 w-3.5" />
            <span>{addLabel}</span>
          </button>
        )}
      </div>
      {children && <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-nowrap sm:items-center sm:shrink-0 sm:justify-end">{children}</div>}
    </div>
  );
}
