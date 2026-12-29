import Link from 'next/link';

import { PumpTruck } from '@/components/map/pump-truck';
import { STAGE_TEXT } from '@/components/map/stage-colors';
import { TruckPlaceText } from '@/components/schedule/truck-place-line';
import type { MapTruck } from '@/features/map/types';
import { cn } from '@/lib/utils';

interface TruckListProps {
  trucks: MapTruck[];
  selectedId: string | null;
  onSelect: (pumpId: string) => void;
}

/** Every truck and where it is. Choosing one with a pin moves the map to it. */
export function TruckList({ trucks, selectedId, onSelect }: TruckListProps) {
  if (trucks.length === 0) return <p className="p-4 text-sm text-slate-500">No pumps yet. Add one on the Pumps page.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {trucks.map((truck) => (
        <li
          key={truck.pumpId}
          className={cn('flex items-center gap-2 pr-3 transition-colors', selectedId === truck.pumpId ? 'bg-brand-light' : 'hover:bg-slate-50')}
        >
          <button
            type="button"
            disabled={!truck.coords}
            aria-pressed={selectedId === truck.pumpId}
            onClick={() => onSelect(truck.pumpId)}
            className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left enabled:cursor-pointer"
          >
            <PumpTruck className={cn('h-6 w-12', truck.place ? STAGE_TEXT[truck.place.tone] : 'text-slate-300')} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-slate-900">{truck.name}</span>
              {truck.place ? (
                <TruckPlaceText place={truck.place} className="mt-0.5 text-xs" />
              ) : (
                <span className="mt-0.5 block text-xs text-slate-500">No position yet today</span>
              )}
              {truck.place?.since && <span className="mt-0.5 block text-[11px] text-slate-500">Since {truck.place.since}</span>}
              {truck.place && truck.place.spot !== 'unknown' && !truck.coords && (
                <span className="mt-0.5 block text-[11px] text-slate-500">Address not found on the map</span>
              )}
            </span>
          </button>
          {truck.place && (
            <Link
              href={`/orders/${truck.place.orderNumber}`}
              className="shrink-0 text-xs font-semibold text-slate-700 underline underline-offset-2 hover:text-brand"
            >
              {truck.place.orderNumber}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
