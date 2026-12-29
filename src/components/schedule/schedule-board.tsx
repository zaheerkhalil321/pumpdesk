"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format, parse } from "date-fns";
import { ScheduleHeader } from "@/components/schedule/schedule-header";
import { ScheduleToolbar } from "@/components/schedule/schedule-toolbar";
import { TimelineGrid } from "@/components/schedule/timeline-grid";
import { WeekBoard } from "@/components/schedule/week-board";
import { onBranchBoard } from "@/features/orders/board-day";
import type { JobMatch } from "@/features/orders/job-search";
import { filterBookings } from "@/features/orders/week";
import { MobileRigCardView } from "@/components/schedule/mobile-rig-card-view";
import { useIsMobile } from "@/hooks/use-mobile";
import { findOverlap } from "@/features/orders/conflicts";
import { findTravelClash } from "@/features/orders/travel";
import { ScheduleEmptyState } from "@/components/schedule/schedule-empty-state";
import { ScheduleNoMatches } from "@/components/schedule/schedule-no-matches";
import { BranchNoPumpsState } from "@/components/schedule/branch-no-pumps-state";
import { UnassignedJobsDrawer } from "@/components/schedule/unassigned-jobs-drawer";
import { ScheduleLegend } from "@/components/schedule/schedule-legend";
import { NewOrderModal } from "@/components/schedule/new-order-modal";
import { OrderDossierModal } from "@/components/schedule/order-dossier-popover";
import { OperatorSwapDialog, type OperatorRef } from "@/components/schedule/operator-swap-dialog";
import { MoveDetailsDialog, type MoveDetails } from "@/components/schedule/move-details-dialog";
import { TravelClashDialog, type PendingTravelClash } from "@/components/schedule/travel-clash-dialog";
import { clockFromHour } from "@/features/orders/mappers";
import {
  PumpLane,
  ScheduleBooking,
  ScheduleViewMode,
} from "@/components/schedule/schedule-types";
import { updateOrder } from "@/features/orders/server/actions";
import { reportAction } from "@/lib/action-feedback";
import { toast } from "sonner";
import { CredentialAlertBanner } from "@/components/schedule/credential-alert-banner";
import type { CredentialAlertItem } from "@/features/fleet/types";
import { scheduleHref, scheduleReturnParams, type ScheduleReturn } from "@/lib/schedule-return";
import type { DayCounts, OrderFormOperator, OrderFormOptions } from "@/features/orders/types";
import { AlertTriangle, Loader2, X, Plus } from "lucide-react";

/** An operator's name picked out in a toast. */
function Bold({ children }: { children: React.ReactNode }) {
  return <strong className="font-semibold text-foreground">{children}</strong>;
}

interface ScheduleBoardProps {
  credentialAlerts: CredentialAlertItem[];
  /** Real pumps from the database, one lane each. */
  pumps: PumpLane[];
  /** Every pump the booking form offers: the board's own first, then the other branches'. */
  bookablePumps: PumpLane[];
  /** The day's orders on every branch, so an overlap on another branch's pump is still caught. */
  allBookings: ScheduleBooking[];
  /** The next morning's pours on every branch, for the same overlap check. */
  allNextDayBookings: ScheduleBooking[];
  /** Real customers, sites, suppliers... for the booking form. They may still be on their way. */
  orderOptions: Promise<OrderFormOptions>;
  /** The operators a job can be given to. */
  operators: OrderFormOperator[];
  /** Each pump's usual operator, by pump id. */
  defaultOperatorIds: Record<string, string | null>;
  /** The day being shown (yyyy-MM-dd). */
  date: string;
  /** The active branch's (or company's) time zone, for the live job states and the "now" line. */
  timezone: string;
  /** Active branches with their timezones, for the branch switcher when a company has >1 branch. */
  branches?: { id: string; name: string; code: string; timezone: string }[];
  /** Currently selected branch id, or "all" for every branch. */
  selectedBranchId?: string;
  /** Pours on that day, each on a pump, with the after-midnight part of the day before's overnight pours. */
  bookings: ScheduleBooking[];
  /** The next day's pours on this day's hours past midnight (24+): checked for overlaps, never drawn. */
  nextDayBookings: ScheduleBooking[];
  /** The view in the URL (?view=), or null when the address has none. */
  view: ScheduleViewMode | null;
  /** The whole week's orders (Monday to Sunday), on a pump or not. */
  weekBookings: ScheduleBooking[];
  /** The day's orders are still on their way: it is outside the weeks already loaded. */
  isLoading: boolean;
  /** Opens another day or view of this board. Only the address changes; nothing waits for the server. */
  onNavigate: (href: string, how: "push" | "replace") => void;
  /** Today in the company's timezone (yyyy-MM-dd). */
  todayIso: string;
  /** Upcoming orders that still need a pump. */
  unassignedJobs: ScheduleBooking[];
  /** Orders per day around the shown day, for the calendar. */
  dayCounts: DayCounts;
  /** Owners and admins can delete an order from its popup. */
  canDelete: boolean;
}

export function ScheduleBoard({
  credentialAlerts,
  pumps,
  bookablePumps,
  allBookings,
  allNextDayBookings,
  orderOptions,
  operators,
  defaultOperatorIds,
  date,
  timezone,
  branches = [],
  selectedBranchId = "all",
  bookings: savedBookings,
  nextDayBookings,
  view,
  weekBookings,
  isLoading,
  onNavigate,
  todayIso,
  unassignedJobs,
  dayCounts,
  canDelete,
}: ScheduleBoardProps) {
  const router = useRouter();
  const [, startSaving] = useTransition();
  // A dragged card moves at once; the saved data replaces it when the server answers (or puts it back on failure).
  const [bookings, moveBooking] = useOptimistic(
    savedBookings,
    (current, move: { id: string; pumpId: string; startHour: number; operator?: OperatorRef | null }) =>
      current.map((b) =>
        b.id === move.id
          ? {
              ...b,
              pumpId: move.pumpId,
              startHour: move.startHour,
              // The pour keeps its place inside the block (prep comes first).
              pourHour: move.startHour + (b.pourHour - b.startHour),
              // A new operator is not dispatched yet, so the card goes back to a draft.
              ...("operator" in move
                ? {
                    operator: move.operator?.name ?? null,
                    operatorId: move.operator?.id ?? null,
                    dispatchStatus: move.operator ? ("draft" as const) : ("unassigned" as const),
                    acknowledgedAt: undefined,
                  }
                : {}),
            }
          : b,
      ),
  );

  // Noon, so formatting in another timezone never lands on the neighbouring day.
  const currentDate = parse(`${date} 12:00`, "yyyy-MM-dd HH:mm", new Date());
  const [searchQuery, setSearchQuery] = useState("");
  const isMobile = useIsMobile();
  // The chosen view stays in the address (?view=week), so a refresh or a shared link keeps it.
  const userViewMode = view;
  const viewMode: ScheduleViewMode = userViewMode ?? (isMobile ? "list" : "day");
  const boardAt = (day: string, mode: ScheduleViewMode | null, branch: string = selectedBranchId): ScheduleReturn => ({
    date: day,
    ...(mode ? { view: mode } : {}),
    ...(branch && branch !== "all" ? { branch } : {}),
  });
  const scheduleUrl = (...args: Parameters<typeof boardAt>) => scheduleHref(boardAt(...args));
  // This board, for links that leave it and come back.
  const board = boardAt(date, userViewMode);
  const setCurrentDate = (next: Date) => onNavigate(scheduleUrl(format(next, "yyyy-MM-dd"), userViewMode), "push");
  const changeViewMode = (mode: ScheduleViewMode) => onNavigate(scheduleUrl(date, mode), "replace");
  const changeBranch = (nextBranchId: string) => {
    setSelectedPumpId("all");
    router.push(scheduleUrl(date, userViewMode, nextBranchId));
  };
  const [selectedPumpId, setSelectedPumpId] = useState("all");
  const [selectedOperator, setSelectedOperator] = useState("all");
  const isFiltered = selectedPumpId !== "all" || selectedOperator !== "all" || searchQuery.trim() !== "";
  const clearFilters = () => {
    setSelectedPumpId("all");
    setSelectedOperator("all");
    setSearchQuery("");
  };

  // Quick Booking Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerInitialPump, setDrawerInitialPump] = useState<string | undefined>();
  const [drawerInitialHour, setDrawerInitialHour] = useState<number | undefined>();
  const [editingBooking, setEditingBooking] = useState<ScheduleBooking | null>(null);

  const [showAlertBanner, setShowAlertBanner] = useState(true);

  // Filtered pumps based on dropdown selections
  // A branch picked in the filter that has no pumps: no lanes to book on, so the board says so.
  const pickedBranch = branches.find((b) => b.id === selectedBranchId);
  const pickedBranchHasNoPumps = Boolean(pickedBranch) && pumps.length === 0;
  const filteredPumps = pumps.filter((pump) => {
    if (selectedPumpId !== "all" && pump.id !== selectedPumpId) return false;
    if (selectedOperator !== "all") {
      const hasOperatorJob = bookings.some(
        (b) => b.pumpId === pump.id && b.operator === selectedOperator
      );
      if (!hasOperatorJob) return false;
    }
    return true;
  });

  // Each pump's branch timezone, so a lane in another state shows its own "now".
  const branchZone = new Map(branches.map((b) => [b.id, b.timezone]));
  const laneTimezones: Record<string, string> = {};
  for (const pump of pumps) {
    const zone = pump.branchId ? branchZone.get(pump.branchId) : undefined;
    if (zone) laneTimezones[pump.id] = zone;
  }

  // Filtered bookings based on search query & operator selection
  const filteredBookings = bookings.filter((b) => {
    if (selectedOperator !== "all" && b.operator !== selectedOperator) return false;
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      b.customerName.toLowerCase().includes(query) ||
      b.jobSiteName.toLowerCase().includes(query) ||
      b.orderNumber.toLowerCase().includes(query)
    );
  });

  // The week view has its own list: every job of the week, filtered the same way.
  const filteredWeekBookings = filterBookings(weekBookings, {
    pumpId: selectedPumpId,
    operator: selectedOperator,
    search: searchQuery,
  });
  // An overnight order's after-midnight card is counted on the day it starts, not again here.
  const shownBookings = viewMode === "week" ? filteredWeekBookings : filteredBookings.filter((b) => !b.continuesFromDay);
  // What a new or moved order is checked against: the day's cards and the next morning's pours.
  const clashBookings = [...allBookings, ...allNextDayBookings];

  const dispatchedCount = shownBookings.filter(
    (b) => b.dispatchStatus === "dispatched"
  ).length;
  const draftCount = shownBookings.filter(
    (b) => b.operator && b.dispatchStatus !== "dispatched"
  ).length;
  const needsOperatorCount = shownBookings.filter(
    (b) => !b.operator
  ).length;

  const handleOpenNewBooking = (pumpId?: string, hour?: number) => {
    setEditingBooking(null);
    setDrawerInitialPump(pumpId);
    setDrawerInitialHour(hour || 14);
    setIsDrawerOpen(true);
  };

  const handleAssignJobFromDrawer = (job: ScheduleBooking) => {
    setEditingBooking(job);
    setDrawerInitialPump(undefined);
    setDrawerInitialHour(job.pourHour);
    setIsDrawerOpen(true);
  };

  /** The operator on a card, with their id, or null when the card has none. */
  const operatorOf = (booking: ScheduleBooking): OperatorRef | null => {
    const found = operators.find((o) => o.name === booking.operator);
    return found ? { id: found.id, name: found.name } : null;
  };

  /** The usual operator of a pump, or null when it has none. */
  const usualOperatorOf = (pumpId: string): OperatorRef | null => {
    const found = operators.find((o) => o.id === defaultOperatorIds[pumpId]);
    return found ? { id: found.id, name: found.name } : null;
  };

  /**
   * Moves a card to a pump and start hour. With `operatorChange` the operator changes too.
   * The toast offers Undo, which puts back the pump, the time and the operator.
   */
  const moveOrder = (
    booking: ScheduleBooking,
    version: number,
    targetPumpId: string,
    targetStartHour: number,
    options: { isUndo?: boolean; operatorChange?: { from: OperatorRef | null; to: OperatorRef | null } } = {},
  ) => {
    const { isUndo = false, operatorChange } = options;
    const targetPump = pumps.find((p) => p.id === targetPumpId);
    // The card moves as a whole block; the order's pour time is where the pour sits inside it.
    const prepHours = booking.pourHour - booking.startHour;
    const clock = clockFromHour(targetStartHour + prepHours);

    startSaving(async () => {
      moveBooking({
        id: booking.id,
        pumpId: targetPumpId,
        startHour: targetStartHour,
        ...(operatorChange ? { operator: operatorChange.to } : {}),
      });
      const result = await updateOrder({
        id: booking.jobId!,
        version,
        date,
        pourTime: clock,
        equipmentId: targetPumpId,
        ...(operatorChange ? { employeeId: operatorChange.to?.id ?? null } : {}),
        // Moving to another pump starts the job from the yard again; undoing the move puts the old answer back.
        ...(isUndo ? { linkedToPrevious: booking.linkedToPrevious } : {}),
      });
      if (!reportAction(result, { entity: "order", refresh: () => router.refresh() })) return;
      const description = `${booking.customerName} on ${targetPump?.code || "Pump"} at ${clock}`;
      if (isUndo) {
        toast.success("Move undone", { description });
        return;
      }
      const clash = findOverlap(clashBookings, {
        pumpId: targetPumpId,
        startHour: targetStartHour,
        durationHours: booking.durationHours,
        ignoreId: booking.id,
      });
      const clashNote = clash ? ` Overlaps ${clash.customerName} on the same pump.` : "";
      const undo = {
        label: "Undo",
        onClick: () =>
          moveOrder(booking, result.data.version, booking.pumpId, booking.startHour, {
            isUndo: true,
            operatorChange: operatorChange ? { from: operatorChange.to, to: operatorChange.from } : undefined,
          }),
      };

      const range = (start: number) =>
        `${clockFromHour(start + prepHours)} - ${clockFromHour(start + prepHours + booking.pourHours)}`;
      const notes: string[] = [];
      if (operatorChange?.to && booking.dispatchStatus === "dispatched") {
        notes.push(`${operatorChange.from?.name ?? "The previous operator"} was told about this job. ${operatorChange.to.name} needs it dispatched again.`);
      }
      if (operatorChange && !operatorChange.to) {
        notes.push(`${operatorChange.from?.name ?? "The operator"} is no longer on this job. Pick an operator before dispatching.`);
      }
      if (clash) notes.push(`Overlaps ${clash.customerName} (${clash.orderNumber}) on the same pump.`);
      const details: MoveDetails = {
        title: operatorChange ? "Operator changed" : "Job rescheduled",
        customerName: booking.customerName,
        orderNumber: booking.orderNumber,
        pump: {
          from: pumps.find((p) => p.id === booking.pumpId)?.code ?? "Pump",
          to: targetPump?.code ?? "Pump",
        },
        time: { from: range(booking.startHour), to: range(targetStartHour) },
        operator: operatorChange
          ? { from: operatorChange.from?.name ?? "No operator", to: operatorChange.to?.name ?? "No operator" }
          : undefined,
        notes,
        onUndo: undo.onClick,
      };
      const detailsButton = { label: "Details", onClick: () => setMoveDetails(details) };

      if (operatorChange) {
        // A warning-style toast, so a changed operator stands out from an ordinary move.
        toast.warning("Operator changed", {
          description: (
            <span>
              <Bold>{operatorChange.from?.name ?? "No operator"}</Bold> to <Bold>{operatorChange.to?.name ?? "no operator"}</Bold>.{" "}
              {booking.customerName} on <span className="whitespace-nowrap">{targetPump?.code || "Pump"}</span> at{" "}
              <span className="whitespace-nowrap">{clock}</span>.{clashNote}
            </span>
          ),
          duration: 9000,
          action: undo,
          cancel: detailsButton,
        });
        return;
      }
      toast.success("Job rescheduled", {
        description: (
          <span>
            {booking.customerName} on <span className="whitespace-nowrap">{targetPump?.code || "Pump"}</span> at{" "}
            <span className="whitespace-nowrap">{clock}</span>.{clashNote}
          </span>
        ),
        action: undo,
        cancel: detailsButton,
      });
    });
  };

  // What the last drag changed, opened from the toast's Details button.
  const [moveDetails, setMoveDetails] = useState<MoveDetails | null>(null);

  // A dispatched job dragged to a pump with a different usual operator waits here for an answer.
  const [pendingSwap, setPendingSwap] = useState<{
    booking: ScheduleBooking;
    targetPumpId: string;
    targetStartHour: number;
    current: OperatorRef;
    usual: OperatorRef;
  } | null>(null);

  // A drag that leaves too little drive time between two jobs waits here for an answer.
  const [pendingTravel, setPendingTravel] = useState<{
    booking: ScheduleBooking;
    targetPumpId: string;
    targetStartHour: number;
    suggestedStartHour: number | null;
    clash: PendingTravelClash;
  } | null>(null);

  const handleRescheduleBooking = (
    bookingId: string,
    targetPumpId: string,
    targetStartHour: number
  ) => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking?.jobId || booking.version === undefined) return;
    if (booking.pumpId === targetPumpId && booking.startHour === targetStartHour) return;

    const prepHours = booking.pourHour - booking.startHour;
    const travel = findTravelClash(bookings, {
      pumpId: targetPumpId,
      startHour: targetStartHour,
      durationHours: booking.durationHours,
      prepHours,
      travelMinutes: booking.travelMinutes,
      linked: booking.linkedToPrevious && booking.pumpId === targetPumpId,
      ignoreId: booking.id,
    });
    if (travel) {
      setPendingTravel({
        booking,
        targetPumpId,
        targetStartHour,
        suggestedStartHour: travel.suggestedPourHour === null ? null : travel.suggestedPourHour - prepHours,
        clash: {
          kind: travel.kind,
          customerName: booking.customerName,
          otherCustomerName: travel.other.customerName,
          otherOrderNumber: travel.other.orderNumber,
          gapMinutes: travel.gapMinutes,
          travelMinutes: travel.travelMinutes,
          suggestedPourClock: travel.suggestedPourHour === null ? null : clockFromHour(travel.suggestedPourHour),
          chosenPourClock: clockFromHour(targetStartHour + prepHours),
        },
      });
      return;
    }
    continueReschedule(booking, targetPumpId, targetStartHour);
  };

  const answerTravel = (moveToSuggested: boolean) => {
    if (!pendingTravel) return;
    const { booking, targetPumpId, targetStartHour, suggestedStartHour } = pendingTravel;
    setPendingTravel(null);
    continueReschedule(booking, targetPumpId, moveToSuggested && suggestedStartHour !== null ? suggestedStartHour : targetStartHour);
  };

  const continueReschedule = (booking: ScheduleBooking, targetPumpId: string, targetStartHour: number) => {
    if (booking.version === undefined) return;

    // Moving to another pump brings that pump's usual operator, like choosing it in a form.
    if (booking.pumpId !== targetPumpId) {
      const current = operatorOf(booking);
      const usual = usualOperatorOf(targetPumpId);
      const sameOperator = current?.id === usual?.id;

      if (!sameOperator) {
        if (booking.dispatchStatus === "dispatched") {
          // Already sent to someone: ask, unless the new pump has no usual operator (then they stay).
          if (current && usual) {
            setPendingSwap({ booking, targetPumpId, targetStartHour, current, usual });
            return;
          }
        } else {
          moveOrder(booking, booking.version, targetPumpId, targetStartHour, {
            operatorChange: { from: current, to: usual },
          });
          return;
        }
      }
    }
    moveOrder(booking, booking.version, targetPumpId, targetStartHour);
  };

  const answerSwap = (switchOperator: boolean) => {
    if (!pendingSwap) return;
    const { booking, targetPumpId, targetStartHour, current, usual } = pendingSwap;
    setPendingSwap(null);
    if (booking.version === undefined) return;
    moveOrder(
      booking,
      booking.version,
      targetPumpId,
      targetStartHour,
      switchOperator ? { operatorChange: { from: current, to: usual } } : {},
    );
  };

  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [isDossierOpen, setIsDossierOpen] = useState(false);
  const [focusJob, setFocusJob] = useState<{ id: string } | null>(null);

  const selectedCard = selectedBookingId
    ? bookings.find((b) => b.id === selectedBookingId) ||
      weekBookings.find((b) => b.id === selectedBookingId) ||
      null
    : null;
  // The after-midnight card of an overnight order opens the whole order, and the board stays on this day.
  const selectedDossierBooking = selectedCard?.wholeOrder
    ? { ...selectedCard.wholeOrder, nextJobNumber: selectedCard.nextJobNumber }
    : selectedCard;

  const handleBookingClick = (booking: ScheduleBooking) => {
    setSelectedBookingId(booking.id);
    setIsDossierOpen(true);
  };

  /** A job from the search list, on any day: its day opens with the job's details, and the search is done. */
  const openFoundJob = (match: JobMatch) => {
    // A job without a pump is on no lane of its day: its own page opens instead.
    if (!match.pumpId) {
      router.push(`/orders/${match.orderNumber}?${new URLSearchParams(scheduleReturnParams(board)).toString()}`);
      return;
    }
    clearFilters();
    setFocusJob({ id: match.id });
    setSelectedBookingId(match.id);
    setIsDossierOpen(true);
    const homePumpIds = new Set(bookablePumps.filter((p) => p.branchId === selectedBranchId).map((p) => p.id));
    const isOnThisBoard = selectedBranchId === "all" || onBranchBoard([match], selectedBranchId, homePumpIds).length > 0;
    if (isOnThisBoard) onNavigate(scheduleUrl(match.date, userViewMode), "push");
    // Another branch's job: the board of all branches has it.
    else router.push(scheduleUrl(match.date, userViewMode, "all"));
  };

  const handleQuickEditFromDossier = (booking: ScheduleBooking) => {
    setEditingBooking(booking);
    setIsDrawerOpen(true);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full space-y-4">
      {/* ── 1. Top Header (Title, the open day, + New booking) ── */}
      <ScheduleHeader
        currentDate={currentDate}
        onDateChange={setCurrentDate}
        dayCounts={dayCounts}
        branchId={selectedBranchId}
        onNewBookingClick={() => handleOpenNewBooking()}
      />

      {/* ── 2. Toolbar (Date navigator, View toggle, Filter dropdowns, V2 Expand) ── */}
      <ScheduleToolbar
        currentDate={currentDate}
        date={date}
        todayIso={todayIso}
        isLoading={isLoading}
        onDateChange={setCurrentDate}
        dayCounts={dayCounts}
        bookingCount={shownBookings.length}
        dispatchedCount={dispatchedCount}
        draftCount={draftCount}
        needsOperatorCount={needsOperatorCount}
        viewMode={viewMode}
        onViewModeChange={changeViewMode}
        pumps={pumps}
        operatorNames={operators.map((o) => o.name)}
        selectedPumpId={selectedPumpId}
        onSelectPump={setSelectedPumpId}
        selectedOperator={selectedOperator}
        onSelectOperator={setSelectedOperator}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onPickJob={openFoundJob}
        timezone={timezone}
        branches={branches}
        selectedBranchId={selectedBranchId}
        onSelectBranch={changeBranch}
      />

      {/* ── Alert Banner: operator CDL / medical cert expiring within 30 days ── */}
      <CredentialAlertBanner alerts={credentialAlerts} />

      {/* ── Alert Banner: Jobs needing pump assignment (Screenshot 3) ── */}
      {showAlertBanner && unassignedJobs.length > 0 && (
        <div className="bg-amber-50/90 border border-amber-200/90 rounded-xl px-4 py-2.5 flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-amber-950">
              {unassignedJobs.length}{" "}
              {unassignedJobs.length === 1 ? "job needs" : "jobs need"} a pump assignment
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleAssignJobFromDrawer(unassignedJobs[0])}
              className="h-7 px-3 bg-white border border-slate-200/90 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
            >
              Review
            </button>
            <button
              type="button"
              onClick={() => setShowAlertBanner(false)}
              className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ── 3. Schedule Content: Mobile Card View (Cards Mode) OR Gantt Timeline Grid (Grid Mode) ── */}
      {pickedBranchHasNoPumps ? (
        <BranchNoPumpsState branchName={pickedBranch?.name ?? "this branch"} onShowAllBranches={() => changeBranch("all")} />
      ) : viewMode === "week" ? (
        <WeekBoard
          date={date}
          todayIso={todayIso}
          bookings={filteredWeekBookings}
          loaded={!isLoading}
          isFiltered={isFiltered}
          onBookingClick={handleBookingClick}
          onDateChange={setCurrentDate}
        />
      ) : isLoading ? (
        // Instead of empty lanes, which would read as a day with no jobs.
        <p
          role="status"
          className="flex min-h-64 items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm font-medium text-muted-foreground"
        >
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading this day&apos;s jobs
        </p>
      ) : viewMode === "list" ? (
        <MobileRigCardView
          pumps={filteredPumps}
          bookings={filteredBookings}
          dayBookings={bookings}
          allBookings={allBookings}
          onBookingClick={handleBookingClick}
          onSlotClick={(pumpId, hour) => handleOpenNewBooking(pumpId, hour)}
          timezone={timezone}
        />
      ) : (
        <TimelineGrid
          date={date}
          timezone={timezone}
          laneTimezones={laneTimezones}
          focusJob={focusJob}
          pumps={filteredPumps}
          bookings={filteredBookings}
          dayBookings={bookings}
          allBookings={allBookings}
          nextDayBookings={nextDayBookings}
          onSlotClick={(pumpId, hour) => handleOpenNewBooking(pumpId, hour)}
          onBookingClick={handleBookingClick}
          onRescheduleBooking={handleRescheduleBooking}
        />
      )}

      {/* ── 4. Empty State Card (Visible when schedule is clear for the day in Grid view) ── */}
      {!pickedBranchHasNoPumps && viewMode !== "week" && !isLoading && filteredBookings.length === 0 && (
        bookings.length > 0 ? (
          <ScheduleNoMatches onClear={clearFilters} />
        ) : (
          <ScheduleEmptyState onNewBookingClick={() => handleOpenNewBooking()} />
        )
      )}

      {/* ── 5. Unassigned Jobs Accordion ── */}
      <UnassignedJobsDrawer
        unassignedJobs={unassignedJobs}
        onAssignJob={handleAssignJobFromDrawer}
      />

      {/* ── 6. Bottom Helper & Legend Bar (Desktop) ── */}
      <div className="hidden md:block">
        <ScheduleLegend />
      </div>

      {/* ── 7. New Order / Booking Modal (Screenshot 1: V1 + V2 Quick Dispatch Flow) ── */}
      <NewOrderModal
        isOpen={isDrawerOpen}
        onOpenChange={setIsDrawerOpen}
        pumps={bookablePumps}
        options={orderOptions}
        initialPumpId={drawerInitialPump}
        initialHour={drawerInitialHour}
        editingBooking={editingBooking}
        bookings={allBookings}
        clashBookings={clashBookings}
        date={date}
        branches={branches}
        boardBranchId={selectedBranchId === "all" ? undefined : selectedBranchId}
        board={board}
      />

      <MoveDetailsDialog details={moveDetails} onClose={() => setMoveDetails(null)} />

      <OperatorSwapDialog
        swap={
          pendingSwap
            ? {
                customerName: pendingSwap.booking.customerName,
                pumpCode: pumps.find((p) => p.id === pendingSwap.targetPumpId)?.code ?? "That pump",
                current: pendingSwap.current,
                usual: pendingSwap.usual,
              }
            : null
        }
        onKeep={() => answerSwap(false)}
        onSwitch={() => answerSwap(true)}
        onCancel={() => setPendingSwap(null)}
      />

      <TravelClashDialog
        clash={pendingTravel?.clash ?? null}
        onMove={() => answerTravel(true)}
        onKeep={() => answerTravel(false)}
        onCancel={() => setPendingTravel(null)}
      />

      {/* ── 8. Order Dossier Popover (Screenshot 3) ── */}
      <OrderDossierModal
        isOpen={isDossierOpen}
        onOpenChange={setIsDossierOpen}
        booking={selectedDossierBooking}
        pumps={bookablePumps}
        operators={operators}
        canDelete={canDelete}
        timezone={timezone}
        board={board}
        onQuickEdit={handleQuickEditFromDossier}
        overlapWith={
          selectedDossierBooking && selectedDossierBooking.pumpId && selectedDossierBooking.serviceDate === date
            ? findOverlap(clashBookings, {
                pumpId: selectedDossierBooking.pumpId,
                startHour: selectedDossierBooking.startHour,
                durationHours: selectedDossierBooking.durationHours,
                ignoreId: selectedDossierBooking.id,
              })
            : null
        }
        onOpenOrder={(other) => setSelectedBookingId(other.id)}
      />

      {/* ── 9. Mobile Floating Action Button (FAB) for 1-Hand Booking ── */}
      <button
        type="button"
        onClick={() => handleOpenNewBooking()}
        className="fixed bottom-6 right-5 z-40 md:hidden h-14 w-14 rounded-full bg-brand hover:bg-brand-hover text-white shadow-xl flex items-center justify-center active:scale-95 transition-all cursor-pointer border-2 border-white/20"
        title="New booking"
        aria-label="New booking"
      >
        <Plus className="h-6 w-6" />
      </button>
    </div>
  );
}