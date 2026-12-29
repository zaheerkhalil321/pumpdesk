import Link from 'next/link';
import { Clock, MapPin, User, type LucideIcon } from 'lucide-react';

import { useVolumeUnit } from '@/components/providers/volume-unit-provider';
import { TruckPlaceText } from '@/components/schedule/truck-place-line';
import type { MapTruck } from '@/features/map/types';

function Row({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs text-slate-600">
      <Icon className="mt-px size-3.5 shrink-0 text-slate-400" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

/** A truck's details over its pin: what it is doing, for whom, where, when and with which operator. */
export function TruckCard({ truck }: { truck: MapTruck }) {
  const volume = useVolumeUnit();
  const { place, job } = truck;
  return (
    <div className="w-60 cursor-default rounded-xl border border-slate-200 bg-white p-3 text-left shadow-xl">
      <div className="flex items-baseline justify-between gap-2">
        <p className="truncate text-sm font-bold text-slate-900">{truck.name}</p>
        <p className="truncate text-[11px] text-slate-500">{truck.model}</p>
      </div>
      {place && <TruckPlaceText place={place} className="mt-1 text-xs" />}
      {place?.since && <p className="mt-0.5 pl-4 text-[11px] text-slate-500">Since {place.since}</p>}
      {place && job && (
        <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
          <p className="truncate text-xs font-semibold text-slate-900">{job.customerName}</p>
          <Row icon={MapPin}>{place.address}</Row>
          <Row icon={Clock}>
            Pour {job.pourTime}
            {job.volume > 0 && ` · ${volume.format(job.volume)}`}
          </Row>
          <Row icon={User}>{job.operator ?? 'No operator'}</Row>
          <Link
            href={`/orders/${place.orderNumber}`}
            className="inline-block pt-0.5 text-xs font-semibold text-slate-900 underline underline-offset-2 hover:text-brand"
          >
            Open {place.orderNumber}
          </Link>
        </div>
      )}
    </div>
  );
}
