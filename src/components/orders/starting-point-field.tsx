'use client';

import { AlertCircle, MapPin, Truck } from 'lucide-react';

import { DriveTimeCallout } from '@/components/orders/drive-time-callout';
import type { DriveTimeStatus } from '@/components/orders/use-drive-time';
import { clockFromHour } from '@/features/orders/mappers';
import type { StartingPoint } from '@/features/orders/travel';
import type { DayBlock } from '@/features/orders/types';
import { cn } from '@/lib/utils';

interface StartingPointFieldProps {
  /** The job before this one on the pump that day. */
  previous: DayBlock;
  value: StartingPoint | null;
  onChange: (value: StartingPoint) => void;
  /** Google's drive time for the chosen start. */
  drive: DriveTimeStatus;
  /** The form was submitted without an answer. */
  showError: boolean;
  className?: string;
}

/** Asked when the pump already has an earlier job that day: where does the operator start from? */
export function StartingPointField({ previous, value, onChange, drive, showError, className }: StartingPointFieldProps) {
  const choices = [
    {
      value: 'previous' as const,
      icon: MapPin,
      label: 'Previous job',
      detail: `${previous.orderNumber} · ${previous.siteAddress} · ends ${clockFromHour(previous.startHour + previous.durationHours)}`,
    },
    { value: 'yard' as const, icon: Truck, label: 'Yard or branch', detail: "The operator's yard, or the pump's branch" },
  ];

  return (
    <fieldset className={className}>
      <legend className="mb-1 block text-xs font-semibold text-slate-700">Where does the operator start from?</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              'flex cursor-pointer items-start gap-2 rounded-lg border bg-white px-3 py-2 transition-colors',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40',
              value === choice.value ? 'border-brand bg-brand-light' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60',
              showError && !value && 'border-red-400',
            )}
          >
            <input
              type="radio"
              name="starting-point"
              value={choice.value}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
              className="sr-only"
            />
            <choice.icon className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', value === choice.value ? 'text-brand' : 'text-slate-400')} />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-slate-900">{choice.label}</span>
              <span className="block text-[11px] leading-snug text-slate-500">{choice.detail}</span>
            </span>
          </label>
        ))}
      </div>
      {showError && !value && (
        <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-medium text-red-600">
          <AlertCircle className="h-3 w-3 shrink-0" />
          Choose where the operator starts from.
        </p>
      )}
      {value && <DriveTimeCallout drive={drive} previousOrder={previous.orderNumber} />}
    </fieldset>
  );
}
