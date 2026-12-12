'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { Factory } from 'lucide-react';

import { INACTIVE_BADGE, INACTIVE_BADGE_CLASS } from '@/features/lists/options';
import { findSupplier, supplierMatches } from '@/features/suppliers/options';
import type { OrderFormSupplier } from '@/features/suppliers/types';
import { cn } from '@/lib/utils';

interface SupplierComboboxProps {
  value: string;
  onChange: (value: string) => void;
  /** The company's suppliers; inactive ones show last, faded, and can't be picked. A new typed name is added on save. */
  suppliers: OrderFormSupplier[];
  placeholder?: string;
  className?: string;
  onBlur?: () => void;
}

/** Type to search the supplier list, pick one, or keep typing a new name to add it. */
export function SupplierCombobox({ value, onChange, suppliers, placeholder, className, onBlur }: SupplierComboboxProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);

  const typed = value.trim();
  const existing = findSupplier(suppliers, typed);
  const matches = useMemo(() => supplierMatches(suppliers, typed), [suppliers, typed]);
  // Arrow keys move only over suppliers that can be picked.
  const pickable = matches.filter((s) => s.isActive);
  const isNew = typed !== '' && !existing;
  const isTurnedOff = existing ? !existing.isActive : false;

  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
    setActive(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!pickable.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % pickable.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? pickable.length - 1 : i - 1));
    } else if (e.key === 'Enter' && open && active >= 0 && active < pickable.length) {
      e.preventDefault();
      pick(pickable[active].name);
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
          onBlur?.();
        }
      }}
    >
      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-expanded={open && matches.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className={cn(
            'w-full h-10 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-900 outline-none transition-colors shadow-2xs placeholder:text-slate-400 focus:border-brand',
            className,
          )}
        />
        <Factory className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />

        {open && matches.length > 0 && (
          <ul
            id={listId}
            role="listbox"
            className="absolute z-50 mt-1 w-full max-h-60 overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
          >
            {matches.map((s, index) =>
              s.isActive ? (
                <li
                  key={s.id}
                  role="option"
                  aria-selected={index === active}
                  tabIndex={-1}
                  // Keep focus in the input so the list does not close before the click lands.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(s.name)}
                  onMouseEnter={() => setActive(index)}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-2 text-xs text-slate-800',
                    index === active ? 'bg-brand-light text-brand' : 'hover:bg-slate-50',
                  )}
                >
                  <span className="font-semibold">{s.name}</span>
                  {s.phone && <span className="ml-2 text-slate-400">{s.phone}</span>}
                </li>
              ) : (
                <li
                  key={s.id}
                  role="option"
                  aria-disabled="true"
                  aria-selected={false}
                  onMouseDown={(e) => e.preventDefault()}
                  className="flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs text-slate-800 opacity-40 cursor-not-allowed"
                >
                  <span className="truncate">
                    <span className="font-semibold">{s.name}</span>
                    {s.phone && <span className="ml-2 text-slate-400">{s.phone}</span>}
                  </span>
                  <span
                    className={cn('px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0', INACTIVE_BADGE_CLASS)}
                  >
                    {INACTIVE_BADGE}
                  </span>
                </li>
              ),
            )}
          </ul>
        )}
      </div>

      {isTurnedOff && (
        <p className="mt-1 text-[10.5px] font-medium leading-snug text-slate-500">
          This supplier is turned off in Settings.
        </p>
      )}
      {isNew && (
        <p className="mt-1 text-[10.5px] font-medium leading-snug text-brand">
          New supplier, it will be added to your list when you save.
        </p>
      )}
    </div>
  );
}
