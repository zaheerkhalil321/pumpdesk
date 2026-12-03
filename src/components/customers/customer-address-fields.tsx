'use client';

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface AddressValue {
  line1: string;
  city: string;
  state: string;
  postalCode: string;
}

interface CustomerAddressFieldsProps {
  idPrefix: string;
  value: AddressValue;
  onChange: (value: AddressValue) => void;
  /** Messages for a bad state or ZIP, shown under the row. */
  errors?: Partial<Record<'state' | 'postalCode', string | undefined>>;
}

const inputClass =
  'h-10 text-sm font-medium text-slate-900 border-slate-200 bg-white placeholder:text-slate-400 focus-visible:border-brand rounded-lg shadow-2xs';

/** Street, city, state and ZIP. Used for a customer's address and their billing address. */
export function CustomerAddressFields({ idPrefix, value, onChange, errors }: CustomerAddressFieldsProps) {
  const message = errors?.state ?? errors?.postalCode;
  const set = (change: Partial<AddressValue>) => onChange({ ...value, ...change });
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label htmlFor={`${idPrefix}-street`} className="text-xs font-semibold text-slate-700 block">
          Street address
        </label>
        <Input
          id={`${idPrefix}-street`}
          value={value.line1}
          onChange={(e) => set({ line1: e.target.value })}
          placeholder="e.g. 18 Main Street"
          className={inputClass}
        />
      </div>
      <div className="grid grid-cols-[1fr_4.5rem_6rem] gap-3">
        <div className="space-y-1.5 min-w-0">
          <label htmlFor={`${idPrefix}-city`} className="text-xs font-semibold text-slate-700 block">
            City
          </label>
          <Input
            id={`${idPrefix}-city`}
            value={value.city}
            onChange={(e) => set({ city: e.target.value })}
            placeholder="e.g. Rockland"
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-state`} className="text-xs font-semibold text-slate-700 block">
            State
          </label>
          <Input
            id={`${idPrefix}-state`}
            value={value.state}
            onChange={(e) => set({ state: e.target.value.toUpperCase() })}
            maxLength={2}
            placeholder="ME"
            aria-invalid={Boolean(errors?.state)}
            className={cn(inputClass, errors?.state && 'border-red-500 bg-red-50/20')}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-zip`} className="text-xs font-semibold text-slate-700 block">
            ZIP
          </label>
          <Input
            id={`${idPrefix}-zip`}
            value={value.postalCode}
            onChange={(e) => set({ postalCode: e.target.value })}
            maxLength={10}
            inputMode="numeric"
            placeholder="04841"
            aria-invalid={Boolean(errors?.postalCode)}
            className={cn(inputClass, errors?.postalCode && 'border-red-500 bg-red-50/20')}
          />
        </div>
      </div>
      {message && <p className="text-[11px] text-red-500 font-medium">{[errors?.state, errors?.postalCode].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}
