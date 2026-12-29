'use client';

import { useMemo, useState } from 'react';

import { GoogleTruckMap } from '@/components/map/google-truck-map';
import { PlainMap } from '@/components/map/plain-map';
import { TruckList } from '@/components/map/truck-list';
import { PageHeader } from '@/components/ui/page-header';
import { pinsOf } from '@/features/map/pins';
import type { MapTruck } from '@/features/map/types';
import type { Coords } from '@/features/places/coords';
import { GOOGLE_MAPS_KEY } from '@/lib/google-maps';

/** The Map page: every truck in a list, and on the map where its operator's last step puts it. */
export function TruckMap({ trucks, home }: { trucks: MapTruck[]; home: Coords }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hasGoogle, setHasGoogle] = useState(GOOGLE_MAPS_KEY !== '');
  const pins = useMemo(() => pinsOf(trucks), [trucks]);

  return (
    <div className="w-full space-y-5 p-4 sm:p-6 lg:p-8">
      <PageHeader title="Map" description="Where each truck is, from its operator's last step. Not live GPS." />
      <div className="grid overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs lg:h-[calc(100dvh-13rem)] lg:min-h-[420px] lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="h-[55dvh] min-h-[300px] lg:order-2 lg:h-full">
          {hasGoogle ? (
            <GoogleTruckMap pins={pins} home={home} selectedId={selectedId} onSelect={setSelectedId} onFail={() => setHasGoogle(false)} />
          ) : (
            <PlainMap pins={pins} home={home} selectedId={selectedId} onSelect={setSelectedId} />
          )}
        </div>
        <div className="border-t border-slate-200 lg:order-1 lg:overflow-y-auto lg:border-r lg:border-t-0">
          <TruckList trucks={trucks} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
      </div>
    </div>
  );
}
