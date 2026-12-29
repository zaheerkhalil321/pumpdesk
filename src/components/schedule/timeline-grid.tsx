'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { DndContext, DragOverlay, pointerWithin, type DragEndEvent, type DragMoveEvent } from '@dnd-kit/core';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { DraggableCard, DroppableLane, useTimelineSensors } from './timeline-dnd';
import { QUARTER_COL_SPANS, QUARTER_COL_STARTS, QUARTER_GRID, QUARTERS_PER_DAY, quarterIndex, quarterSpan } from './timeline-columns';
import { cn } from '@/lib/utils';
import { PumpLane, ScheduleBooking } from './schedule-types';
import { clockFromHour } from '@/features/orders/mappers';
import { findOverlap, pourHourForSlot } from '@/features/orders/conflicts';
import { formatDuration, formatDurationShort, PREP_MINUTES } from '@/features/orders/duration';
import { TooltipProvider } from '@/components/ui/tooltip';
import { TimelineCardContent } from './timeline-card-content';
import { pumpDayOf } from './pump-day';
import { PumpIconTile } from './pump-icon-tile';
import { TruckPlaceLine } from './truck-place-line';
import { boardNowIn, liveStateOf, progressStepOf, stageLabelOf, stageToneOf } from './live-status';
import { useBoardClock } from './use-board-clock';
import { useVolumeUnit } from '@/components/providers/volume-unit-provider';
import { formatInTimeZone } from 'date-fns-tz';
import { otherZoneLabel, timezoneName } from '@/lib/us-timezones';

/** "7:00 - 10:00 AM": a span between two hours, shortened when both are in the same half of the day. */
function hourRangeLabel(startHour: number, endHour: number): string {
  const start = clockFromHour(startHour);
  const end = clockFromHour(endHour);
  const samePeriod = start.slice(-2) === end.slice(-2);
  return `${samePeriod ? start.slice(0, -3) : start} - ${end}`;
}

/** When the pour starts and ends, so the card never has to be read off the hour columns. */
function timeRangeLabel(booking: ScheduleBooking): string {
  return hourRangeLabel(booking.pourHour, booking.pourHour + booking.pourHours);
}

/** How long the drive line before a job is drawn: 15-minute steps (at least 1 hour so its words fit). */
function drawnTravelQuarters(travelMinutes: number): number {
  return travelMinutes > 0 ? Math.max(4, Math.ceil(travelMinutes / 15)) : 0;
}

function drawnTravelHours(travelMinutes: number): number {
  return drawnTravelQuarters(travelMinutes) / 4;
}

/** The board covers the full day; jobs can start as early as 12 AM or as late as 11 PM. */
const TIMELINE_HOURS = Array.from({ length: 24 }, (_, hour) => ({
  hour,
  label: `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`,
}));

/** The screen opens scrolled to this hour, since most days run 5 AM to 5 PM. */
const FIRST_VISIBLE_HOUR = 5;

// Tailwind needs the full class names in the source, so the hour columns are spelled out (the "now" line uses them).
// Column 1 is 12 AM, column 24 is 11 PM.
const COL_STARTS = [
  'col-start-1',
  'col-start-2',
  'col-start-3',
  'col-start-4',
  'col-start-5',
  'col-start-6',
  'col-start-7',
  'col-start-8',
  'col-start-9',
  'col-start-10',
  'col-start-11',
  'col-start-12',
  'col-start-13',
  'col-start-14',
  'col-start-15',
  'col-start-16',
  'col-start-17',
  'col-start-18',
  'col-start-19',
  'col-start-20',
  'col-start-21',
  'col-start-22',
  'col-start-23',
  'col-start-24',
];

// Width of the prep and clean-up strips as a share of the card, 0 to 45%.
const STRIP_BASIS = [
  'basis-[0%]',
  'basis-[1%]',
  'basis-[2%]',
  'basis-[3%]',
  'basis-[4%]',
  'basis-[5%]',
  'basis-[6%]',
  'basis-[7%]',
  'basis-[8%]',
  'basis-[9%]',
  'basis-[10%]',
  'basis-[11%]',
  'basis-[12%]',
  'basis-[13%]',
  'basis-[14%]',
  'basis-[15%]',
  'basis-[16%]',
  'basis-[17%]',
  'basis-[18%]',
  'basis-[19%]',
  'basis-[20%]',
  'basis-[21%]',
  'basis-[22%]',
  'basis-[23%]',
  'basis-[24%]',
  'basis-[25%]',
  'basis-[26%]',
  'basis-[27%]',
  'basis-[28%]',
  'basis-[29%]',
  'basis-[30%]',
  'basis-[31%]',
  'basis-[32%]',
  'basis-[33%]',
  'basis-[34%]',
  'basis-[35%]',
  'basis-[36%]',
  'basis-[37%]',
  'basis-[38%]',
  'basis-[39%]',
  'basis-[40%]',
  'basis-[41%]',
  'basis-[42%]',
  'basis-[43%]',
  'basis-[44%]',
  'basis-[45%]',
];

// How much of a live job's block has gone by, in steps of 5%.
const PROGRESS_WIDTHS = [
  'w-[0%]', 'w-[5%]', 'w-[10%]', 'w-[15%]', 'w-[20%]', 'w-[25%]', 'w-[30%]', 'w-[35%]', 'w-[40%]', 'w-[45%]', 'w-[50%]',
  'w-[55%]', 'w-[60%]', 'w-[65%]', 'w-[70%]', 'w-[75%]', 'w-[80%]', 'w-[85%]', 'w-[90%]', 'w-[95%]', 'w-[100%]',
];

// Where the "now" line sits inside its hour column, to the nearest quarter hour.
const QUARTER_LEFT = ['left-0', 'left-1/4', 'left-1/2', 'left-3/4'];

/**
 * The red "now" line down the board, like a wall clock's hand. In the header it carries a "Now" tag;
 * in each pump row it is a thin line behind the cards.
 */
function NowLine({ hour, variant }: { hour: number; variant: 'header' | 'lane' }) {
  const col = Math.min(23, Math.max(0, Math.floor(hour)));
  const quarter = Math.min(3, Math.floor((hour - col) * 4));
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 grid grid-cols-[repeat(24,minmax(0,1fr))]',
        variant === 'header' ? 'z-10' : 'z-[5]',
      )}
    >
      <div className={cn('relative row-start-1 h-full', COL_STARTS[col])}>
        <span className={cn('absolute inset-y-0 w-0.5 -translate-x-1/2 bg-rose-500/60', QUARTER_LEFT[quarter])} />
        {variant === 'header' && (
          <span
            className={cn(
              'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white shadow-sm ring-2 ring-slate-50',
              QUARTER_LEFT[quarter],
            )}
          >
            Now
          </span>
        )}
      </div>
    </div>
  );
}

/** Diagonal hatching for the prep and clean-up strips on either side of a pour. */
const HATCH = 'bg-slate-50 bg-[repeating-linear-gradient(135deg,transparent_0_5px,var(--color-slate-200)_5px_6px)]';

/** A hatched strip beside a pour, for prep before it or clean-up after it. The label shows once the strip is wide enough. */
/**
 * The words on a strip follow its real width on the board (its hours: one hour is one column), not its
 * share of the card, so a half-hour setup is labelled the same on a short pour and a long one.
 */
function StripLabel({
  kind,
  range,
  percent,
  hours,
  className,
}: {
  kind: string;
  range: string;
  percent: number;
  hours: number;
  className?: string;
}) {
  return (
    <div
      className={cn('flex shrink-0 flex-col items-center justify-center overflow-hidden px-px text-center', HATCH, STRIP_BASIS[percent], className)}
      title={`${kind} ${range}`}
    >
      {hours >= 0.4 && <span className="text-[11px] font-extrabold leading-tight text-slate-900">{kind}</span>}
      {hours >= 0.45 && <span className="text-[9.5px] font-bold leading-tight tracking-tight text-slate-700">{range.replace(' - ', '–').replace(/ (AM|PM)$/, '')}</span>}
    </div>
  );
}

// Pours that overlap on one pump are stacked in tracks so none is hidden. Three tracks is the cap.
const MAX_TRACKS = 3;
const LANE_MIN_HEIGHT = ['min-h-[112px]', 'min-h-[224px]', 'min-h-[336px]'];
const OVERLAY_ROWS = ['grid-rows-1', 'grid-rows-2', 'grid-rows-3'];
const ROW_STARTS = ['row-start-1 row-end-2', 'row-start-2 row-end-3', 'row-start-3 row-end-4'];

/** Gives each booking a track (0, 1, 2) so bookings that overlap in time sit on different tracks. */
function assignTracks(bookings: ScheduleBooking[]): { ordered: ScheduleBooking[]; trackOf: Map<string, number>; tracks: number } {
  const ordered = [...bookings].sort((a, b) => a.startHour - b.startHour);
  const trackEnds: number[] = [];
  const trackOf = new Map<string, number>();
  for (const booking of ordered) {
    let track = trackEnds.findIndex((end) => end <= booking.startHour);
    if (track === -1) track = Math.min(trackEnds.length, MAX_TRACKS - 1);
    trackEnds[track] = Math.max(trackEnds[track] ?? 0, booking.startHour + booking.durationHours);
    trackOf.set(booking.id, track);
  }
  return { ordered, trackOf, tracks: Math.max(1, Math.min(trackEnds.length, MAX_TRACKS)) };
}


/**
 * The drive into each job, drawn in the free space just before it: "Travel 30 min" over a line.
 * It turns red when a job driven straight from the one before it has less time than the drive.
 * After the day's last job, a short line shows the pump heading back.
 */
function TravelConnectors({ ordered, trackOf }: { ordered: ScheduleBooking[]; trackOf: Map<string, number> }) {
  if (ordered.length === 0) return null;
  const items: React.ReactNode[] = [];

  // Positions are quarter-hour columns (4 to the hour).
  const endCol = (b: ScheduleBooking) => {
    const start = quarterIndex(b.startHour);
    return start + quarterSpan(start, b.durationHours);
  };

  // Where the last job on each track ends, so a drive line never runs under another card.
  const freeFrom = new Map<number, number>();
  ordered.forEach((booking, i) => {
    const track = trackOf.get(booking.id) ?? 0;
    const start = quarterIndex(booking.startHour);
    const free = start - (freeFrom.get(track) ?? 0);
    freeFrom.set(track, Math.max(freeFrom.get(track) ?? 0, endCol(booking)));
    // An hour of free space fits "Travel 5 min"; half an hour fits only "5 min"; a quarter hour the line alone.
    // The full words are always in the tooltip.
    if (free < 1 || booking.travelMinutes <= 0) return;
    const showLabel = free >= 2;
    const compactLabel = free < 4;

    const previous = ordered.slice(0, i).reverse().find((b) => (trackOf.get(b.id) ?? 0) === track);
    const gapMinutes = previous
      ? Math.round((booking.startHour - (previous.startHour + previous.durationHours)) * 60)
      : Number.POSITIVE_INFINITY;
    const short = gapMinutes < booking.travelMinutes;
    const span = Math.min(free, drawnTravelQuarters(booking.travelMinutes));
    const label = `Travel ${formatDuration(booking.travelMinutes)}`;
    const shownLabel = compactLabel ? formatDurationShort(booking.travelMinutes) : label;

    items.push(
      <div
        key={`travel-${booking.id}`}
        title={`${label}${short ? ` - only ${formatDuration(Math.max(0, gapMinutes))} after the job before` : ''}`}
        className={cn('relative flex items-center self-center', ROW_STARTS[track], QUARTER_COL_STARTS[start - span], QUARTER_COL_SPANS[span - 1])}
      >
        <span className={cn('h-2 w-2 shrink-0 rounded-full', short ? 'bg-rose-500' : 'bg-slate-400')} />
        <span className={cn('h-0.5 flex-1', short ? 'bg-rose-500' : 'bg-slate-400')} />
        {showLabel && (
        <span
          className={cn(
            'absolute bottom-1.5 left-1/2 max-w-full -translate-x-1/2 truncate whitespace-nowrap rounded bg-white/90 px-1 text-[11px] font-bold leading-tight',
            short ? 'text-rose-600' : 'text-slate-600',
          )}
        >
          {shownLabel}
        </span>
        )}
      </div>,
    );
  });

  const last = ordered[ordered.length - 1];
  const lastEnd = endCol(last);
  if (lastEnd <= QUARTERS_PER_DAY - 4) {
    items.push(
      <div
        key="shop-back"
        title="Back to the yard"
        className={cn('flex items-center self-center', ROW_STARTS[trackOf.get(last.id) ?? 0], QUARTER_COL_STARTS[lastEnd], QUARTER_COL_SPANS[3])}
      >
        <span className="h-px flex-1 bg-slate-400" />
        <span className="h-2 w-2 shrink-0 rounded-full bg-slate-400" />
      </div>,
    );
  }

  return <>{items}</>;
}

interface TimelineGridProps {
  /** The day shown (yyyy-MM-dd) and the company's time zone, for the live states and the "now" line. */
  date: string;
  timezone: string;
  /** Each pump's branch timezone, when it differs from the board's: its lane's "now" line follows it. */
  laneTimezones?: Record<string, string>;
  /** A job picked in the search: the board scrolls sideways to its card. */
  focusJob?: { id: string } | null;
  pumps: PumpLane[];
  bookings: ScheduleBooking[];
  /** Every job of the day, also those a search or filter hides: each pump's day total counts them all. */
  dayBookings: ScheduleBooking[];
  /** The day's jobs of every branch, for where each truck is now. */
  allBookings: ScheduleBooking[];
  /** The next day's pours on this day's hours past midnight (24+): a late card that runs into one shows the overlap. */
  nextDayBookings?: ScheduleBooking[];
  onSlotClick: (pumpId: string, hour: number) => void;
  onBookingClick: (booking: ScheduleBooking) => void;
  onRescheduleBooking: (
    bookingId: string,
    targetPumpId: string,
    targetStartHour: number,
  ) => void;
}

export function TimelineGrid({
  date,
  timezone,
  laneTimezones,
  focusJob = null,
  pumps,
  bookings,
  dayBookings,
  allBookings,
  nextDayBookings = [],
  onSlotClick,
  onBookingClick,
  onRescheduleBooking,
}: TimelineGridProps) {
  const volume = useVolumeUnit();
  const scrollRef = useRef<HTMLDivElement>(null);

  // The board's clock, for the red "now" line and the live badges. Fresh data comes from LiveUpdates.
  const now = useBoardClock(timezone);
  const isToday = now?.date === date;

  // Restore the dispatcher's horizontal scroll before paint (e.g. returning from an order form),
  // otherwise open on the working day (5 AM) instead of midnight.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const key = `pumpdesk:schedule-scroll:${date}`;
    let restored = false;
    try {
      const saved = sessionStorage.getItem(key);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 0) {
          el.scrollLeft = parsed;
          restored = true;
        }
      }
    } catch {
      // Ignore storage failures in private browsing.
    }
    if (!restored) {
      const labelWidth = el.querySelector<HTMLElement>('[data-lane-label]')?.offsetWidth ?? 0;
      el.scrollLeft = ((el.scrollWidth - labelWidth) / TIMELINE_HOURS.length) * FIRST_VISIBLE_HOUR;
    }

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        try {
          sessionStorage.setItem(key, String(Math.round(el.scrollLeft)));
        } catch {
          // Ignore storage failures.
        }
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [date]);

  // After the scroll above, so the picked job wins over the remembered place.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const card = focusJob && el?.querySelector<HTMLElement>(`[data-booking-id="${CSS.escape(focusJob.id)}"]`);
    if (!el || !card) return;
    const labelWidth = el.querySelector<HTMLElement>('[data-lane-label]')?.offsetWidth ?? 0;
    // The hour before the job stays in view, with its prep.
    const before = (el.scrollWidth - labelWidth) / TIMELINE_HOURS.length;
    el.scrollLeft += card.getBoundingClientRect().left - el.getBoundingClientRect().left - labelWidth - before;
  }, [focusJob, date]);

  // ── Dragging a card (mouse, or hold-then-drag on a tablet) ──
  const dndId = useId();
  const sensors = useTimelineSensors();
  const [draggedBookingId, setDraggedBookingId] = useState<string | null>(null);
  // Where the card would land: shown as a dashed box on that pump's row.
  const [dropTarget, setDropTarget] = useState<{ pumpId: string; startHour: number } | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const lastOverPumpId = useRef<string | null>(null);
  // A drag that ends with the mouse over a card should not also open it.
  const justDragged = useRef(false);
  const draggedBooking = bookings.find((b) => b.id === draggedBookingId) ?? null;

  /**
   * The pump under the pointer, and a start time moved by whole hours from the card's own,
   * so a 7:30 pour stays on the half hour. Measured from the screen, so it is right after the board scrolls.
   */
  const measureTarget = (bookingId: string, pumpId: string | null, fallbackDeltaX = 0) => {
    const scroller = scrollRef.current;
    const booking = bookings.find((b) => b.id === bookingId);
    if (!scroller || !booking || !pumpId) return null;
    const card = scroller.querySelector<HTMLElement>(`[data-booking-id="${bookingId}"]`);
    const lane = scroller.querySelector<HTMLElement>(`[data-lane-id="${pumpId}"]`);
    if (!card || !lane) return null;
    const hourWidth = lane.getBoundingClientRect().width / TIMELINE_HOURS.length;
    const overlay = overlayRef.current;
    const deltaX = overlay
      ? overlay.getBoundingClientRect().left - card.getBoundingClientRect().left
      : fallbackDeltaX;
    const minutes = booking.startHour % 1;
    const startHour = Math.min(23 + minutes, Math.max(minutes, booking.startHour + Math.round(deltaX / hourWidth)));
    return { pumpId, startHour };
  };

  const showTarget = (target: { pumpId: string; startHour: number } | null) =>
    setDropTarget((prev) =>
      prev?.pumpId === target?.pumpId && prev?.startHour === target?.startHour ? prev : target,
    );

  const handleDragMove = ({ active, over }: DragMoveEvent) => {
    lastOverPumpId.current = over ? String(over.id) : null;
    showTarget(measureTarget(String(active.id), lastOverPumpId.current));
  };

  const endDrag = () => {
    setDraggedBookingId(null);
    setDropTarget(null);
    lastOverPumpId.current = null;
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 0);
  };

  const handleDragEnd = ({ active, over, delta }: DragEndEvent) => {
    const target = measureTarget(String(active.id), over ? String(over.id) : null, delta.x);
    endDrag();
    if (target) onRescheduleBooking(String(active.id), target.pumpId, target.startHour);
  };

  return (
    <TooltipProvider>
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={pointerWithin}
      // Scroll the board only when the pointer is right at its edge, so a short drag stays put.
      autoScroll={{ threshold: { x: 0.08, y: 0.1 } }}
      onDragStart={({ active }) => setDraggedBookingId(String(active.id))}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onDragCancel={endDrag}
    >
    <div className="w-full rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
      <div
        ref={scrollRef}
        // The board scrolls itself near the edges while dragging; keep the landing box in step.
        onScroll={() => {
          if (draggedBookingId) showTarget(measureTarget(draggedBookingId, lastOverPumpId.current));
        }}
        className="overflow-x-auto min-w-full"
      >
        <div className="min-w-[2800px]">
          {/* ── 1. HEADER ROW ── */}
          <div className="flex border-b border-slate-200 bg-slate-50/80 text-slate-600 font-semibold text-xs sticky top-0 z-30">
            {/* Frozen Left Header */}
            <div data-lane-label className="w-[110px] sm:w-[180px] shrink-0 px-2.5 sm:px-3 py-2.5 border-r border-slate-200 bg-slate-50 sticky left-0 z-40 flex items-center gap-2">
              <span className="text-slate-700">Pumps</span>
            </div>

            {/* 24 Time Header Slots */}
            <div className="flex-1 grid grid-cols-[repeat(24,minmax(0,1fr))] min-w-[2600px] relative">
              {isToday && now && <NowLine hour={now.hour} variant="header" />}
              {TIMELINE_HOURS.map((slot) => (
                <div
                  key={slot.hour}
                  className="py-2.5 text-center border-r border-slate-200/80 last:border-r-0 tracking-tight"
                >
                  {slot.label}
                </div>
              ))}
            </div>
          </div>

          {/* ── 2. PUMP TIMELINE LANES ── */}
          <div className="divide-y divide-slate-200/80">
            {pumps.map((pump) => {
              const pumpBookings = bookings.filter((b) => b.pumpId === pump.id);
              // A pump in another branch's zone: its lane shows that zone's clock, like its cards.
              const laneZone = laneTimezones?.[pump.id];
              const laneZoneLabel = otherZoneLabel(laneZone, timezone);
              const laneNow = now && now.at !== undefined && laneZone && laneZone !== timezone ? boardNowIn(laneZone, now.at) : now;
              const { ordered, trackOf, tracks } = assignTracks(pumpBookings);
              const pumpDay = pumpDayOf(pump.id, dayBookings);

              return (
                <div
                  key={pump.id}
                  className={cn(
                    'flex group hover:bg-slate-50/30 transition-colors relative',
                    LANE_MIN_HEIGHT[tracks - 1],
                  )}
                >
                  {/* Left Column: Pump Specs (Frozen Left) */}
                  <div className="w-[110px] sm:w-[180px] shrink-0 px-2 sm:px-3 py-3 border-r border-slate-200 bg-white group-hover:bg-slate-50/60 sticky left-0 z-20 flex items-center gap-1.5 sm:gap-2.5 transition-colors shadow-[2px_0_4px_-2px_rgba(0,0,0,0.03)]">
                    <PumpIconTile isBusy={pumpDay.isBusy} />

                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-sm text-slate-900 truncate tracking-tight">
                        {pump.code}
                      </p>
                      <p
                        className="text-[11px] text-slate-500 font-medium truncate mt-0.5 hidden sm:block"
                        title={pump.name}
                      >
                        {pump.name}
                      </p>
                      <p
                        className={cn(
                          'mt-0.5 truncate text-[11px] tabular-nums',
                          pumpDay.isBusy ? 'font-semibold text-brand' : 'font-medium text-slate-500',
                        )}
                      >
                        {pumpDay.label}
                        {pumpDay.volume > 0 && <span className="hidden sm:inline"> · {volume.short(pumpDay.volume)}</span>}
                      </p>
                      <TruckPlaceLine pumpId={pump.id} bookings={allBookings} timezone={timezone} className="mt-1" />
                      {/* Another branch's truck, here for this branch's jobs: say whose it is */}
                      {pump.sharedFrom && (
                        <p className="mt-0.5 truncate text-[10.5px] font-medium text-slate-400" title={`Default branch: ${pump.sharedFrom}`}>
                          From {pump.sharedFrom}
                        </p>
                      )}
                      {/* A pump in another zone: its yard's clock, since its cards run on that time */}
                      {laneZone && laneZoneLabel && now?.at !== undefined && (
                        <p
                          className="mt-0.5 truncate text-[11px] font-medium tabular-nums text-slate-500"
                          title={`${timezoneName(laneZone)}: this pump's jobs run on this clock`}
                        >
                          {formatInTimeZone(now.at, laneZone, 'h:mm a')}{' '}
                          <span className="font-semibold text-orange-600">{laneZoneLabel}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right Timeline Area: 24-Column Grid */}
                  <DroppableLane pumpId={pump.id} className="flex-1 relative min-w-[2600px]">
                    {/* Layer A: 24 hourly cells; an empty one starts a booking */}
                    <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] h-full">
                      {TIMELINE_HOURS.map((slot) => {
                        // Booked if any part of the hour is taken as drawn: the drive line, setup, pour or clean-up.
                        const isBooked = pumpBookings.some((b) => {
                          const busyFrom = b.startHour - drawnTravelHours(b.travelMinutes);
                          return busyFrom < slot.hour + 1 && slot.hour < b.startHour + b.durationHours;
                        });

                        return (
                          <div
                            key={slot.hour}
                            onClick={() =>
                              !isBooked &&
                              !justDragged.current &&
                              onSlotClick(pump.id, pourHourForSlot(slot.hour, pumpBookings, PREP_MINUTES / 60))
                            }
                            aria-disabled={isBooked || undefined}
                            className={cn(
                              'border-r border-slate-100 last:border-r-0 relative flex items-center justify-center p-1.5 transition-all select-none',
                              // Over the drive-back line while pointed at, so the line never runs through "Add".
                              isBooked ? 'cursor-not-allowed' : 'cursor-pointer hover:z-[15] hover:bg-slate-50',
                            )}
                          >
                            {/* Interactive dynamic hover slot for other empty cells */}
                            {!isBooked && !draggedBookingId && (
                              <div className="w-full h-full rounded-lg border border-dashed border-slate-200 opacity-0 hover:opacity-100 hover:border-brand/40 hover:bg-brand-light/40 text-brand flex items-center justify-center gap-1 text-[11px] font-medium transition-all">
                                <Plus className="h-3 w-3" />
                                <span>Add</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {laneNow?.date === date && <NowLine hour={laneNow.hour} variant="lane" />}

                    {/* Layer B: Bookings Overlay Grid (Spans across all booked hours) */}
                    <div className={cn('grid h-full absolute inset-0 p-1.5 gap-y-1.5 pointer-events-none z-10', QUARTER_GRID, OVERLAY_ROWS[tracks - 1])}>
                      {ordered.map((booking) => {
                        // Quarter-hour columns, so a 6:30 start sits at 6:30. A card that runs past midnight stops at the end of the day.
                        const startQuarter = quarterIndex(booking.startHour);
                        const spanQuarters = quarterSpan(startQuarter, booking.durationHours);
                        const startColClass = QUARTER_COL_STARTS[startQuarter];
                        const spanColClass = QUARTER_COL_SPANS[spanQuarters - 1];
                        // The card's length in hours on the board, for sizing the strips and the compact layout.
                        const actualSpan = spanQuarters / 4;

                        const isBeingDragged = draggedBookingId === booking.id;
                        // Cut at the end of the day: the rest is on tomorrow's board.
                        const runsPastMidnight = !booking.continuesFromDay && booking.startHour + booking.durationHours > 24;

                        // Prep and clean-up sit beside the pour as hatched strips, sized to their share of the card.
                        const stripPercent = (hours: number) =>
                          Math.min(STRIP_BASIS.length - 1, Math.round((Math.max(0, hours) / actualSpan) * 100));
                        // Past midnight the card is cut at the end of the day, so only the part still on the board is shown.
                        const prepOnBoard = Math.min(booking.pourHour - booking.startHour, actualSpan);
                        const pourOnBoard = Math.min(booking.pourHours, actualSpan - prepOnBoard);
                        const prepPercent = stripPercent(prepOnBoard);
                        const cleanupPercent = stripPercent(
                          Math.min(
                            booking.durationHours - (booking.pourHour - booking.startHour) - booking.pourHours,
                            actualSpan - prepOnBoard - pourOnBoard,
                          ),
                        );

                        // Another pour on this pump at the same time. Allowed, but worth a second look.
                        const overlap = findOverlap([...pumpBookings, ...nextDayBookings], {
                          pumpId: pump.id,
                          startHour: booking.startHour,
                          durationHours: booking.durationHours,
                          ignoreId: booking.id,
                        });

                        // Descriptive tooltip with full un-truncated details
                        // Live state: out on the job, late to site, or done. Drives the beam, glow and badge.
                        const live = liveStateOf(booking, now);
                        const stage = stageLabelOf(booking, live);
                        const tone = stageToneOf(booking, live);
                        // Only a job that is really under way fills up; a late one, or a crew still at the shop, has not started.
                        const progress = live === 'live' && booking.fieldStatus !== 'at_shop' ? progressStepOf(booking, now) : null;

                        const cardTooltip = booking.continuesFromDay
                          ? `${booking.customerName}\nOvernight order: started ${booking.pourTimeLabel ?? ''} the day before, ends ${clockFromHour(booking.durationHours)}.\nClick to view details`
                          : `${booking.customerName}${booking.volumeYards > 0 ? ` • ${volume.format(booking.volumeYards)}` : ''}${booking.bookedByBranch ? `\nBooked by ${booking.bookedByBranch}` : ''}\nSite: ${booking.jobSiteName}\nOperator: ${booking.operator || "Needs operator"} (${booking.acknowledgedAt ? `acknowledged ${booking.acknowledgedAt}` : booking.dispatchStatus || "draft"})\nTime: ${timeRangeLabel(booking)} (${booking.durationHours}h)${booking.endsNextDay ? `\nOvernight: ends ${booking.endsNextDay}` : ''}${overlap ? `\nOverlaps ${overlap.customerName} (${overlap.orderNumber}) at ${timeRangeLabel(overlap)}` : ""}\nDrag to reschedule (on a tablet, hold then drag) • Click to view details`;

                        return (
                          <DraggableCard
                            // A new start time gives a new card, so a card moved along its own row lands too.
                            key={`${booking.id}-${booking.startHour}`}
                            bookingId={booking.id}
                            isDragging={isBeingDragged}
                            // The after-midnight part of an overnight order moves with the order, on its own day.
                            disabled={Boolean(booking.continuesFromDay)}
                            onClick={() => {
                              if (!justDragged.current) onBookingClick(booking);
                            }}
                            className={cn(
                              'pointer-events-auto group relative rounded-lg',
                              'h-full flex items-stretch select-none max-w-full min-w-0',
                              booking.continuesFromDay ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
                              live === 'late' && 'late-ring',
                              live === 'done' && 'opacity-60 saturate-50 transition-opacity hover:opacity-100 hover:saturate-100',
                              ROW_STARTS[trackOf.get(booking.id) ?? 0],
                              startColClass,
                              spanColClass,
                            )}
                            title={cardTooltip}
                          >
                            {/* Time used so far: a soft, still tint from the left. No edge line, no moving light. */}
                            {progress !== null && progress > 0 && (
                              <span
                                aria-hidden
                                className={cn(
                                  'pointer-events-none absolute inset-y-0 left-0 z-[1] rounded-l-lg',
                                  'bg-brand/[0.08]',
                                  progress === 100 && 'rounded-r-lg',
                                  PROGRESS_WIDTHS[progress / 5],
                                )}
                              />
                            )}
                            {booking.continuesFromDay && <MidnightTab side="left" label={`Continues from ${booking.continuesFromDay}`} />}
                            {prepPercent > 0 && (
                              <StripLabel
                                kind="Setup"
                                range={hourRangeLabel(booking.startHour, booking.pourHour)}
                                percent={prepPercent}
                                hours={booking.pourHour - booking.startHour}
                                className="rounded-l-lg"
                              />
                            )}
                            <div
                              className={cn(
                                // A size container: the content picks what to show from this box's own width.
                                '@container flex min-w-0 flex-1 overflow-hidden rounded-lg border border-l-[3.5px] shadow-2xs group-hover:shadow-md',
                                isBeingDragged && 'border-2 border-brand',
                                // An overnight card meets a night tab at the midnight edge (drawn beside it).
                                booking.continuesFromDay && 'rounded-l-none border-l-0',
                                runsPastMidnight && cleanupPercent === 0 && 'rounded-r-none border-r-0',
                                live === 'live' && !isBeingDragged && 'live-beam',
                              // Left border status stripe for instantaneous visual scanning
                              !booking.operator && 'border-l-rose-500',
                              booking.operator && booking.dispatchStatus === 'dispatched' && 'border-l-emerald-500',
                              booking.operator && booking.dispatchStatus !== 'dispatched' && 'border-l-amber-500',
                              !overlap && booking.status === 'onsite' &&
                                'bg-brand-light border-brand/40 text-brand hover:border-brand',
                              !overlap && booking.status === 'travel' &&
                                'bg-slate-100 border-slate-300 text-slate-700 hover:border-slate-400',
                              !overlap && booking.status === 'washout' &&
                                'bg-amber-50 border-amber-300 text-amber-900 hover:border-amber-400',
                              // Two jobs on one pump at once: the whole block turns red so nobody misses it.
                              overlap && 'bg-red-100 border-red-500 text-red-900 hover:border-red-600',
                              )}
                            >
                            <TimelineCardContent
                              booking={booking}
                              overlap={overlap}
                              live={live}
                              stage={stage}
                              tone={tone}
                              yardsLong={volume.format(booking.volumeYards)}
                              yardsShort={`${booking.volumeYards}${volume.unit === 'meters' ? 'm' : 'y'}`}
                              timeLabel={
                                booking.continuesFromDay
                                  ? `${booking.pourTimeLabel ?? ''} - ${clockFromHour(booking.durationHours)}`
                                  : timeRangeLabel(booking)
                              }
                              boardTimezone={timezone}
                            />
                            </div>
                            {cleanupPercent > 0 && (
                              <StripLabel
                                kind="Clean-up"
                                range={hourRangeLabel(booking.pourHour + booking.pourHours, booking.startHour + booking.durationHours)}
                                percent={cleanupPercent}
                                hours={booking.startHour + booking.durationHours - (booking.pourHour + booking.pourHours)}
                                className={runsPastMidnight ? undefined : 'rounded-r-lg'}
                              />
                            )}
                            {runsPastMidnight && <MidnightTab side="right" label={`Continues on ${booking.endsNextDay ?? 'the next day'}`} />}
                          </DraggableCard>
                        );
                      })}
                      <TravelConnectors ordered={ordered} trackOf={trackOf} />
                    </div>

                    {/* Layer C: where the dragged card would land, over everything on this row */}
                    {draggedBooking && dropTarget?.pumpId === pump.id && (
                      <div className={cn('grid absolute inset-0 p-1.5 pointer-events-none z-20', QUARTER_GRID)}>
                        <div
                          className={cn(
                            'flex items-end rounded-lg border-2 border-dashed border-brand bg-brand-light/60 p-1.5',
                            QUARTER_COL_STARTS[quarterIndex(dropTarget.startHour)],
                            QUARTER_COL_SPANS[quarterSpan(quarterIndex(dropTarget.startHour), draggedBooking.durationHours) - 1],
                          )}
                        >
                          <span className="truncate rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-brand shadow-2xs">
                            {clockFromHour(dropTarget.startHour)}
                          </span>
                        </div>
                      </div>
                    )}
                  </DroppableLane>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>

    {/* The card that follows the pointer or finger. No fly-back: the card is moved at once on drop. */}
    <DragOverlay dropAnimation={null}>
      {draggedBooking && (
        <div
          ref={overlayRef}
          className="flex h-full cursor-grabbing flex-col justify-between overflow-hidden rounded-lg border border-brand/50 border-l-[3.5px] border-l-brand bg-white p-2 shadow-xl ring-2 ring-brand/20"
        >
          <span className="truncate text-xs font-bold text-slate-900">{draggedBooking.customerName}</span>
          <span className="truncate text-[10px] font-semibold text-slate-500">
            {dropTarget ? `Drop at ${clockFromHour(dropTarget.startHour)}` : timeRangeLabel(draggedBooking)}
          </span>
        </div>
      )}
    </DragOverlay>
    </DndContext>
    </TooltipProvider>
  );
}

/**
 * The night tab on the midnight edge of an overnight card: a chevron pointing to the day the
 * order carries on to (right) or came from (left), like a page that turns over.
 */
function MidnightTab({ side, label }: { side: 'left' | 'right'; label: string }) {
  const Icon = side === 'right' ? ChevronRight : ChevronLeft;
  return (
    <span
      aria-label={label}
      className={cn(
        'flex w-4 shrink-0 items-center justify-center bg-slate-800 text-amber-300 shadow-2xs',
        side === 'right' ? 'rounded-r-lg' : 'rounded-l-lg',
      )}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={3} />
    </span>
  );
}
