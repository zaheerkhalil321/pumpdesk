'use client';

import type { ReactNode } from 'react';
import { Check, Home } from 'lucide-react';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { BranchOption } from '@/features/fleet/types';
import { cn } from '@/lib/utils';

interface PumpBranchPickerProps {
  /** Branches to offer (active ones, plus the one the pump is already on). */
  branches: BranchOption[];
  branchId: string | null;
  onChange: (branchId: string | null) => void;
  disabled?: boolean;
  /** What the person clicks; it opens the picker. */
  children: ReactNode;
  triggerClassName?: string;
}

/**
 * Picks a pump's default branch: where it parks, which branch board lists it, the clock it runs on
 * and the yard its drive time starts from. Any branch can still book it.
 */
export function PumpBranchPicker({ branches, branchId, onChange, disabled, children, triggerClassName }: PumpBranchPickerProps) {
  return (
    <Popover>
      <PopoverTrigger disabled={disabled} className={cn('cursor-pointer outline-none', triggerClassName)}>
        {children}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-1.5">
        <p className="px-2 pb-1 pt-1 text-[11px] font-semibold text-slate-400">Default branch</p>
        {[{ value: '', label: 'No branch' }, ...branches].map((b) => {
          const id = b.value || null;
          const selected = branchId === id;
          return (
            <button
              key={b.value || 'none'}
              type="button"
              onClick={() => onChange(id)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-slate-700 transition-colors hover:bg-slate-100/70',
                selected && 'bg-brand-light/50 font-semibold text-brand hover:bg-brand-light/50',
              )}
            >
              <Home className={cn('h-3.5 w-3.5 shrink-0', selected ? 'text-brand' : 'text-slate-300')} />
              <span className="min-w-0 flex-1 truncate">{b.label}</span>
              {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
            </button>
          );
        })}
        <p className="px-2 pb-1 pt-1.5 text-[10.5px] leading-snug text-slate-400">
          Its lane shows on this branch&apos;s board. Any branch can still book it.
        </p>
      </PopoverContent>
    </Popover>
  );
}
