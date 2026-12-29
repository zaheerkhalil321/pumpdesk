'use client';

import { useState, type PointerEvent } from 'react';

import { PumpTruck } from '@/components/map/pump-truck';
import { STAGE_TEXT } from '@/components/map/stage-colors';
import { TruckCard } from '@/components/map/truck-card';
import type { MapPin } from '@/features/map/types';
import { cn } from '@/lib/utils';

/** Room a card needs above its pin, and on each side of it, before it is cut off by the map's edge. */
const CARD_HEIGHT = 215;
const CARD_HALF_WIDTH = 125;

type Side = 'left' | 'middle' | 'right';
type Spot = { isBelow: boolean; side: Side };
const OVER: Spot = { isBelow: false, side: 'middle' };

/** Where the card fits: over the pin, or under it near the top edge, and pushed in from the left and right edges. */
function spotFor(pin: HTMLElement): Spot {
  const box = pin.closest('[data-truck-map]')?.getBoundingClientRect();
  if (!box) return OVER;
  const { top, left, width } = pin.getBoundingClientRect();
  const middle = left + width / 2;
  return {
    isBelow: top - box.top < CARD_HEIGHT,
    side: middle - box.left < CARD_HALF_WIDTH ? 'left' : box.right - middle < CARD_HALF_WIDTH ? 'right' : 'middle',
  };
}

const SIDE_CLASSES: Record<Side, string> = {
  left: 'left-0',
  middle: 'left-1/2 -translate-x-1/2',
  right: 'right-0',
};

interface TruckPinProps {
  pin: MapPin;
  selectedId: string | null;
  onSelect: (pumpId: string | null) => void;
  /** The pointer came over the pin or left it, so the map can bring it in front of the others. */
  onHover: (isOver: boolean) => void;
}

/** A pump truck on the map with its name, one row per truck at that spot. Pointing at one, or tapping it, shows its card. */
export function TruckPin({ pin, selectedId, onSelect, onHover }: TruckPinProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [spot, setSpot] = useState<Spot>(OVER);
  const chosen = pin.trucks.find((t) => t.pumpId === selectedId);
  const shown = pin.trucks.find((t) => t.pumpId === hoveredId) ?? chosen;

  // The frame takes the truck's colour; trucks sharing a pin may each have their own.
  const frame = chosen ? 'text-slate-900' : pin.trucks.length === 1 ? STAGE_TEXT[pin.trucks[0].place?.tone ?? 'done'] : 'text-slate-500';

  const enter = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return;
    setSpot(spotFor(event.currentTarget));
    onHover(true);
  };
  const leave = () => {
    setHoveredId(null);
    setSpot(OVER);
    onHover(false);
  };

  return (
    <div data-truck-pin className={cn('relative flex flex-col items-center', frame)} onPointerEnter={enter} onPointerLeave={leave}>
      <div className="relative z-10 flex flex-col rounded-xl border-2 border-current bg-white p-1 shadow-lg">
        {pin.trucks.map((truck) => {
          const tone = STAGE_TEXT[truck.place?.tone ?? 'done'];
          return (
            <button
              key={truck.pumpId}
              type="button"
              aria-label={`${truck.name}: ${truck.place?.label ?? 'no position'}`}
              aria-expanded={shown?.pumpId === truck.pumpId}
              onPointerEnter={(event) => event.pointerType === 'mouse' && setHoveredId(truck.pumpId)}
              onClick={() => onSelect(truck.pumpId === selectedId ? null : truck.pumpId)}
              className="flex cursor-pointer flex-col items-center rounded-lg px-1.5 py-0.5 transition-colors hover:bg-slate-100"
            >
              <PumpTruck className={tone} />
              <span className="flex items-center gap-1 whitespace-nowrap text-[11px] font-bold leading-tight text-slate-900">
                <span className={cn('relative flex size-2', tone)}>
                  {truck.place?.tone === 'pumping' && (
                    <span className="absolute inset-0 rounded-full bg-current opacity-60 motion-safe:animate-ping" />
                  )}
                  <span className="relative size-2 rounded-full bg-current" />
                </span>
                {truck.name}
              </span>
            </button>
          );
        })}
      </div>
      <span className="-mt-1.5 size-3 rotate-45 bg-current shadow-lg" />
      {shown && (
        // The padding joins the card to the pin, so the pointer can move onto it without closing it.
        <div className={cn('absolute z-20', spot.isBelow ? 'top-full pt-1.5' : 'bottom-full pb-1.5', SIDE_CLASSES[spot.side])}>
          <TruckCard truck={shown} />
        </div>
      )}
    </div>
  );
}
