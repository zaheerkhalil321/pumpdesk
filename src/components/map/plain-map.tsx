'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';

import { TruckPin } from '@/components/map/truck-pin';
import { Button } from '@/components/ui/button';
import type { MapPin } from '@/features/map/types';
import type { Coords } from '@/features/places/coords';
import { cn } from '@/lib/utils';
import { clampZoom, shifted, tilesOf, TILE_SIZE, toWorld, viewOf, type MapView, type Size } from '@/lib/web-mercator';

const FIT_PADDING = 90;
const FIT_ZOOM = 13;
const HOME_ZOOM = 9;
/** A chosen truck sits this far below the middle, so its card has room above it. */
const CARD_ROOM = 70;
/** Moving less than this is a click, not a drag. */
const DRAG_START = 4;
/** How far to scroll, or how much to spread two fingers, for one zoom level. */
const WHEEL_STEP = 80;
const PINCH_STEP = 1.5;

/** The view one or more levels closer, with the place `dx`, `dy` from the middle staying where it is. */
function zoomed(view: MapView, levels: number, dx = 0, dy = 0): MapView {
  const zoom = clampZoom(view.zoom + levels);
  if (zoom === view.zoom) return view;
  return { zoom, center: shifted(shifted(view.center, dx, dy, view.zoom), -dx, -dy, zoom) };
}

const isOnPin = (target: EventTarget) => target instanceof Element && target.closest('[data-truck-pin]') !== null;

interface PlainMapProps {
  pins: MapPin[];
  /** Shown when no truck has a pin yet. */
  home: Coords;
  selectedId: string | null;
  onSelect: (pumpId: string | null) => void;
}

/** Every truck on an OpenStreetMap map: what the page shows without a Google key, or when Google fails. */
export function PlainMap({ pins, home, selectedId, onSelect }: PlainMapProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  /** Where the dispatcher moved the map. Until then it fits every truck. */
  const [moved, setMoved] = useState<MapView | null>(null);
  const [lastSelectedId, setLastSelectedId] = useState(selectedId);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const fitted = viewOf(pins.map((pin) => pin.coords), size, FIT_PADDING, FIT_ZOOM) ?? { center: home, zoom: HOME_ZOOM };
  const view = moved ?? fitted;

  // Only a new choice moves the map: fresh data must not pull it back from where the dispatcher is looking.
  if (selectedId !== lastSelectedId) {
    setLastSelectedId(selectedId);
    const chosen = pins.find((pin) => pin.trucks.some((t) => t.pumpId === selectedId));
    if (chosen) setMoved({ zoom: view.zoom, center: shifted(chosen.coords, 0, -CARD_ROOM, view.zoom) });
  }

  const move = (change: (view: MapView) => MapView) => setMoved((current) => change(current ?? fitted));

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) });
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const wheel = useRef(0);
  const onWheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    wheel.current += event.deltaMode === 0 ? event.deltaY : event.deltaY * WHEEL_STEP;
    if (Math.abs(wheel.current) < WHEEL_STEP) return;
    const levels = wheel.current < 0 ? 1 : -1;
    wheel.current = 0;
    const [dx, dy] = fromMiddle(event.clientX, event.clientY);
    move((current) => zoomed(current, levels, dx, dy));
  });
  // React's own wheel handler can't stop the page from scrolling along.
  useEffect(() => {
    const box = boxRef.current;
    const listener = (event: WheelEvent) => onWheel(event);
    box?.addEventListener('wheel', listener, { passive: false });
    return () => box?.removeEventListener('wheel', listener);
  }, []);

  function fromMiddle(clientX: number, clientY: number): [number, number] {
    const box = boxRef.current?.getBoundingClientRect();
    return box ? [clientX - box.left - box.width / 2, clientY - box.top - box.height / 2] : [0, 0];
  }

  /** Fingers, or the mouse, now down on the map. */
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const dragged = useRef(0);
  const spread = useRef(0);

  const spreadNow = () => {
    const [a, b] = [...fingers.current.values()];
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (isOnPin(event.target) || event.button !== 0) return;
    if (fingers.current.size === 0) dragged.current = 0;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    spread.current = spreadNow();
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const last = fingers.current.get(event.pointerId);
    if (!last) return;
    // Two fingers each move the map half way.
    const share = fingers.current.size;
    const [dx, dy] = [(event.clientX - last.x) / share, (event.clientY - last.y) / share];
    dragged.current += Math.abs(dx) + Math.abs(dy);
    if (dragged.current < DRAG_START) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    move((current) => ({ ...current, center: shifted(current.center, -dx, -dy, current.zoom) }));

    if (share !== 2 || spread.current === 0) return;
    const now = spreadNow();
    const ratio = now / spread.current;
    if (ratio < PINCH_STEP && ratio > 1 / PINCH_STEP) return;
    spread.current = now;
    const [a, b] = [...fingers.current.values()];
    const [midX, midY] = fromMiddle((a.x + b.x) / 2, (a.y + b.y) / 2);
    move((current) => zoomed(current, ratio > 1 ? 1 : -1, midX, midY));
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(event.pointerId);
    spread.current = spreadNow();
  };

  const middle = toWorld(view.center, view.zoom);
  const left = Math.round(middle.x - size.width / 2);
  const top = Math.round(middle.y - size.height / 2);

  return (
    <div
      ref={boxRef}
      data-truck-map
      role="region"
      aria-label="Map of the trucks"
      className="relative h-full w-full cursor-grab touch-none select-none overflow-hidden bg-slate-100 active:cursor-grabbing"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClick={(event) => {
        if (dragged.current < DRAG_START && !isOnPin(event.target)) onSelect(null);
      }}
    >
      {size.width > 0 && (
        <>
          <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
            {tilesOf(view, size).map((tile) => (
              <image key={tile.key} href={tile.url} x={tile.x} y={tile.y} width={TILE_SIZE} height={TILE_SIZE} />
            ))}
          </svg>
          {pins.map((pin) => {
            const point = toWorld(pin.coords, view.zoom);
            const isChosen = pin.trucks.some((t) => t.pumpId === selectedId);
            return (
              <PlacedPin
                key={pin.key}
                x={Math.round(point.x) - left}
                y={Math.round(point.y) - top}
                className={hoveredKey === pin.key ? 'z-30' : isChosen ? 'z-20' : 'z-10'}
              >
                <TruckPin
                  pin={pin}
                  selectedId={selectedId}
                  onSelect={onSelect}
                  onHover={(isOver) => setHoveredKey((current) => (isOver ? pin.key : current === pin.key ? null : current))}
                />
              </PlacedPin>
            );
          })}
        </>
      )}
      <div data-truck-pin className="absolute bottom-7 right-3 z-40 flex flex-col gap-1">
        <Button type="button" variant="outline" size="icon" aria-label="Zoom in" onClick={() => move((v) => zoomed(v, 1))}>
          <Plus />
        </Button>
        <Button type="button" variant="outline" size="icon" aria-label="Zoom out" onClick={() => move((v) => zoomed(v, -1))}>
          <Minus />
        </Button>
      </div>
      <a
        data-truck-pin
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener"
        className="absolute bottom-0 right-0 z-40 rounded-tl-md bg-white/85 px-1.5 py-0.5 text-[10px] text-slate-600 hover:underline"
      >
        © OpenStreetMap contributors
      </a>
    </div>
  );
}

/** Puts a pin's tip on a point of the map. It moves with every drag, so its place is set on the element itself. */
function PlacedPin({ x, y, className, children }: { x: number; y: number; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }, [x, y]);
  return (
    <div ref={ref} className={cn('absolute left-0 top-0 cursor-default', className)}>
      {children}
    </div>
  );
}
