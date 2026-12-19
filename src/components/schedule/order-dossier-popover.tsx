'use client';

import React from 'react';
import { openCall, openText } from '@/lib/reach-out';
import { draftOrderText } from '@/features/sms/templates';
import { useRouter } from 'next/navigation';
import { format, parse } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
  ModalCloseButton,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ArrowUpRight, Check, CheckCheck, MapPin, MessageSquare, Moon, Phone, Send, Trash2, TriangleAlert, User, UserCheck, Zap } from 'lucide-react';
import Link from 'next/link';
import { ScheduleBooking, PumpLane } from './schedule-types';
import { updateOrder } from '@/features/orders/server/actions';
import { QUARTER_HOUR_CLOCKS, toInstant } from '@/features/orders/mappers';
import { clashTimeLabel } from '@/features/orders/conflicts';
import { reportAction } from '@/lib/action-feedback';
import type { OrderFormOperator } from '@/features/orders/types';
import { toast } from 'sonner';
import { AppSelect, SelectOption } from '@/components/ui/app-select';
import { scheduleReturnParams, type ScheduleReturn } from '@/lib/schedule-return';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useVolumeUnit } from '@/components/providers/volume-unit-provider';
import { DeleteOrderConfirmDialog } from '@/components/orders/delete-order-confirm-dialog';
import { SendConfirmationButton } from '@/components/orders/send-confirmation-button';
import { BookedByBadge } from '@/components/schedule/booked-by-badge';
import { CrewStatusRow } from '@/components/schedule/crew-status-row';

interface OrderDossierModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  booking: ScheduleBooking | null;
  pumps: PumpLane[];
  /** Real operators the order can be assigned to. */
  operators: OrderFormOperator[];
  onQuickEdit?: (booking: ScheduleBooking) => void;
  /** Another pour on the same pump at the same time, if there is one. */
  overlapWith?: ScheduleBooking | null;
  /** Opens that other order's popup. */
  onOpenOrder?: (booking: ScheduleBooking) => void;
  /** Owners and admins see "Delete order" in the footer. */
  canDelete?: boolean;
  /** The board's timezone, for the crew's live status. */
  timezone: string;
  /** The board this popup is open on, so Back from the order returns to it. */
  board: ScheduleReturn;
}

export function OrderDossierModal({
  isOpen,
  onOpenChange,
  booking,
  pumps,
  operators,
  onQuickEdit,
  overlapWith,
  onOpenOrder,
  canDelete = false,
  timezone,
  board,
}: OrderDossierModalProps) {
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false);
  const [nowMs] = React.useState(() => Date.now());
  const volume = useVolumeUnit();
  const router = useRouter();
  const [isSaving, startSaving] = React.useTransition();
  const [isChangingOperator, setIsChangingOperator] = React.useState(false);
  const [selectedOpToAssign, setSelectedOpToAssign] = React.useState<string>('');

  const [prevBookingId, setPrevBookingId] = React.useState(booking?.id);
  if (booking?.id !== prevBookingId) {
    setPrevBookingId(booking?.id);
    setSelectedOpToAssign('');
    setIsChangingOperator(false);
  }


  if (!booking) return null;

  const assignedPump = pumps.find((p) => p.id === booking.pumpId);
  const operatorDisplayName = booking.operator || '';
  const pumpCode = assignedPump?.code || 'Pump Rig';
  const isDispatched = booking.dispatchStatus === 'dispatched';

  const matchedOperator = operators.find((op) => op.name === operatorDisplayName);
  const operatorPhone = matchedOperator?.phone ?? '';

  const operatorOptions: SelectOption[] = operators.map((op) => ({
    value: op.name,
    label: op.name,
    description: op.phone || undefined,
  }));

  // Contact details saved with the order.
  const contactName = booking.contactName ?? '';
  const contactPhone = booking.contactPhone ?? '';
  const serviceDateLabel = booking.serviceDate
    ? format(parse(booking.serviceDate, 'yyyy-MM-dd', new Date()), 'EEE, MMM d, yyyy')
    : '';

  // Times saved with the order, shown in the order's own timezone.
  const pourTimeStr = booking.pourTimeLabel ?? '';
  const arriveTimeStr = booking.arriveByLabel ?? pourTimeStr;

  // Every 15 minutes; an order saved at an odd time keeps showing it.
  const pourTimeOptions: SelectOption[] = (
    QUARTER_HOUR_CLOCKS.includes(pourTimeStr) || !pourTimeStr
      ? QUARTER_HOUR_CLOCKS
      : [pourTimeStr, ...QUARTER_HOUR_CLOCKS]
  ).map((clock) => ({ value: clock, label: clock }));

  // The dispatch state, as a small pill next to the order number.
  const dispatchPill = isDispatched
    ? { label: booking.acknowledgedAt ? 'Acknowledged' : 'Dispatched', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
    : operatorDisplayName
      ? { label: 'Awaiting dispatch', className: 'bg-slate-100 text-slate-700 border-slate-200' }
      : { label: 'Needs operator', className: 'bg-rose-50 text-rose-700 border-rose-200' };
  const notConfirmed = booking.bookingStatus === 'pending' || booking.bookingStatus === 'inspection_pending';
  const orderTz = booking.timezone ?? timezone;
  const isUpcoming =
    !booking.serviceDate || !pourTimeStr || toInstant(booking.serviceDate, pourTimeStr, orderTz).getTime() > nowMs;
  const operatorFirstName = operatorDisplayName.split(' ')[0] || operatorDisplayName;
  const pumpLine = [assignedPump ? `Pump ${assignedPump.code}` : pumpCode, assignedPump?.boomLength].filter(Boolean).join(' · ');

  // Texts and calls open the phone's own apps.
  const personFor = (recipient: 'contact' | 'operator') =>
    recipient === 'contact'
      ? { recipient, recipientId: booking.contactId ?? '', name: contactName, phone: contactPhone }
      : { recipient, recipientId: matchedOperator?.id ?? '', name: operatorDisplayName, phone: operatorPhone };
  // The text starts with the order's details, like the order page's.
  const handleText = (recipient: 'contact' | 'operator') => {
    const person = personFor(recipient);
    openText({
      ...person,
      draft: draftOrderText(recipient, person.name, {
        orderNumber: booking.orderNumber ?? '',
        customer: booking.customerName ?? '',
        serviceDate: serviceDateLabel,
        pourTime: pourTimeStr,
        siteAddress: [booking.jobSiteName, booking.address !== booking.jobSiteName ? booking.address : '']
          .filter(Boolean)
          .join(', '),
      }),
    });
  };
  const handleCall = (recipient: 'contact' | 'operator') => openCall(personFor(recipient));

  /** Saves an operator or dispatch change, then refreshes the schedule. */
  const saveChange = (
    change: { employeeId?: string | null; dispatch?: boolean },
    success: { title: string; description: string },
  ) => {
    if (!booking.jobId || booking.version === undefined) return;
    const { jobId, version } = booking;
    startSaving(async () => {
      const result = await updateOrder({ id: jobId, version, ...change });
      if (!reportAction(result, { entity: 'order', refresh: () => router.refresh() })) return;
      setIsChangingOperator(false);
      setSelectedOpToAssign('');
      toast.success(success.title, { description: success.description });
    });
  };

  /** Moves the pour to a new time on the same day. Length and arrival lead time stay the same. */
  const handlePourTimeChange = (clock: string) => {
    if (!booking.jobId || booking.version === undefined || clock === pourTimeStr) return;
    const { jobId, version } = booking;
    startSaving(async () => {
      const result = await updateOrder({ id: jobId, version, pourTime: clock });
      if (!reportAction(result, { entity: 'order', refresh: () => router.refresh() })) return;
      toast.success('Pour time changed', {
        description: `${booking.customerName} now pours at ${clock}.`,
      });
    });
  };

  const handleDispatch = () => {
    saveChange(
      { dispatch: true },
      {
        title: 'Job dispatched to operator',
        description: `${operatorDisplayName} is told about this job.`,
      },
    );
  };

  const handleUnassignOperator = () => {
    saveChange(
      { employeeId: null },
      {
        title: 'Operator unassigned',
        description: `${operatorDisplayName || 'Operator'} unassigned from this order.`,
      },
    );
  };

  const handleAssignOperator = (operatorToAssign?: string) => {
    const targetOperator = operatorToAssign || selectedOpToAssign;
    const operator = operators.find((o) => o.name === targetOperator);
    if (!operator) return;
    saveChange(
      { employeeId: operator.id },
      {
        title: 'Operator assigned',
        description: `${operator.name} assigned. You can now dispatch.`,
      },
    );
  };

  // ── Address: first line as entered, second line only when there is one ──
  const rawJobSite = booking.jobSiteName || '';
  const rawAddress = booking.address || '';
  const displayStreet = rawJobSite;
  const displayCityStateZip = rawAddress && rawAddress !== rawJobSite ? rawAddress : '';
  const directionsQuery = [displayStreet, displayCityStateZip].filter(Boolean).join(', ');

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[calc(100%-1.5rem)] sm:max-w-[420px] p-5 rounded-2xl bg-white gap-4 border border-slate-200/90 shadow-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden"
      >
        {/* ── Header: job name, order number and status, pour type and date ── */}
        <div className="flex items-start justify-between gap-3">
          <DialogHeader className="p-0 min-w-0 space-y-1.5">
            <DialogTitle className="text-xl font-bold tracking-tight text-slate-900 leading-snug">
              {booking.customerName}
            </DialogTitle>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-slate-900">{booking.orderNumber}</span>
              <span className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', dispatchPill.className)}>
                {dispatchPill.label}
              </span>
              {notConfirmed && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  {/* Same words as the order's Status, so the popup and the order form agree. */}
                  Pending
                </span>
              )}
              <BookedByBadge branch={booking.bookedByBranch} className="rounded-full px-2" />
            </div>
            <p className="text-xs text-slate-500 font-medium">
              {[
                booking.pourType && booking.pipeFittingSize
                  ? `${booking.pourType} (${booking.pipeFittingSize})`
                  : booking.pourType,
                booking.volumeYards ? volume.format(booking.volumeYards) : '', serviceDateLabel]
                .filter(Boolean)
                .join(' • ')}
            </p>
          </DialogHeader>
          <DialogClose render={<ModalCloseButton size="sm" />} />
        </div>

        {/* ── Where the crew is now, from the operator app ── */}
        <CrewStatusRow booking={booking} timezone={timezone} />

        {/* ── Overlap warning: allowed, but worth a second look ── */}
        {overlapWith && (
          <div className="flex items-start justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-900">
            <div className="flex min-w-0 items-start gap-2">
              <TriangleAlert className="mt-px h-4 w-4 shrink-0 text-red-600" />
              <span>
                <span className="font-bold">Overlap.</span> {overlapWith.customerName} ({overlapWith.orderNumber}) is on
                this pump {clashTimeLabel(overlapWith)}.
              </span>
            </div>
            {onOpenOrder && (
              <button
                type="button"
                onClick={() => onOpenOrder(overlapWith)}
                className="shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 font-semibold text-red-800 underline-offset-2 hover:underline"
              >
                View
              </button>
            )}
          </div>
        )}

        {/* ── Job site with directions ── */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            <div className="text-sm leading-snug min-w-0">
              <p className="font-semibold text-slate-900">{displayStreet}</p>
              {displayCityStateZip && <p className="text-slate-500 mt-0.5 text-xs">{displayCityStateZip}</p>}
              {booking.linesOnSite && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-red-600">
                  <Zap className="h-3.5 w-3.5 shrink-0" />
                  Power lines on site
                </p>
              )}
            </div>
          </div>
          <a
            href={`https://maps.google.com/?q=${encodeURIComponent(directionsQuery)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 text-xs text-brand font-semibold hover:underline shrink-0"
          >
            <span>Directions</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* ── Arrive by | Pour time ── */}
        <div className="grid grid-cols-2 gap-3 border-y border-slate-100 py-3">
          <div>
            <span className="text-xs text-slate-500 block font-medium">Arrive by</span>
            <span className="text-base font-bold text-slate-900 block mt-1">{arriveTimeStr}</span>
          </div>
          <div className="border-l border-slate-100 pl-3">
            <span className="text-xs text-slate-500 block font-medium">Pour time</span>
            <AppSelect
              size="sm"
              value={pourTimeStr}
              onChange={handlePourTimeChange}
              options={pourTimeOptions}
              disabled={isSaving}
              className="mt-1 h-9 text-sm font-bold"
              contentClassName="max-h-64"
            />
          </div>
          {booking.endsNextDay && (
            <div className="col-span-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Moon className="h-3.5 w-3.5 shrink-0" />
              Overnight · ends {booking.endsNextDay}
            </div>
          )}
        </div>

        {/* ── Operator and dispatch ── */}
        {operatorDisplayName && !isChangingOperator ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar className="h-9 w-9 rounded-full border border-slate-200/80 shrink-0">
                  <AvatarFallback className="bg-slate-100 text-slate-700 font-bold text-xs">
                    {operatorDisplayName
                      .split(' ')
                      .map((n) => n[0])
                      .join('')}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-900 truncate block">{operatorDisplayName}</span>
                  <span className="text-xs text-slate-500 truncate block">{pumpLine}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsChangingOperator(true)}
                className="text-xs text-brand font-semibold hover:underline cursor-pointer shrink-0"
              >
                Change operator
              </button>
            </div>

            {operatorPhone && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleCall('operator')}
                  className="h-8 px-3 rounded-lg border-slate-200 text-xs font-semibold text-slate-700 hover:bg-brand-light hover:text-brand gap-1.5 cursor-pointer"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Call</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleText('operator')}
                  className="h-8 px-3 rounded-lg border-slate-200 text-xs font-semibold text-slate-700 hover:bg-brand-light hover:text-brand gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Text</span>
                </Button>
              </div>
            )}

            {isDispatched ? (
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                <div className="flex items-center gap-2">
                  {booking.acknowledgedAt ? (
                    <CheckCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="font-bold text-emerald-900">
                      Dispatched to {operatorFirstName} {booking.dispatchedAt ? `• ${booking.dispatchedAt}` : ''}
                    </p>
                    <p className="text-emerald-800">
                      {booking.acknowledgedAt ? `Acknowledged ${booking.acknowledgedAt}` : 'Not acknowledged yet'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleUnassignOperator}
                  className="font-semibold text-emerald-800 hover:text-rose-600 hover:underline cursor-pointer"
                >
                  Unassign
                </button>
              </div>
            ) : (
              <div>
                <Button
                  type="button"
                  onClick={handleDispatch}
                  disabled={isSaving}
                  className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm gap-2 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  <span>Dispatch to {operatorFirstName}</span>
                </Button>
                <p className="text-[11px] text-slate-400 text-center mt-1.5">
                  {operatorFirstName} will see this job after you dispatch it.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div
            className={cn(
              'p-3 rounded-xl space-y-2',
              operatorDisplayName ? 'bg-slate-50 border border-slate-200' : 'bg-rose-50/70 border border-rose-200',
            )}
          >
            <div className="flex items-center justify-between">
              <span className={cn('text-xs font-semibold', operatorDisplayName ? 'text-slate-700' : 'text-rose-700')}>
                {operatorDisplayName ? 'Change operator' : `Needs operator • ${pumpLine}`}
              </span>
              {operatorDisplayName && (
                <button
                  type="button"
                  onClick={() => {
                    setIsChangingOperator(false);
                    setSelectedOpToAssign('');
                  }}
                  className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
            <AppSelect
              options={operatorOptions}
              value={selectedOpToAssign || (isChangingOperator ? operatorDisplayName : undefined)}
              placeholder="Select an operator"
              onChange={(selectedName) => setSelectedOpToAssign(selectedName)}
              icon={User}
              size="sm"
              className="w-full bg-white"
            />
            <Button
              type="button"
              variant="brand"
              disabled={!selectedOpToAssign || isSaving}
              onClick={() => handleAssignOperator()}
              className="w-full h-9 rounded-xl font-semibold text-xs gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <UserCheck className="h-4 w-4" />
              <span>{selectedOpToAssign ? `Assign ${selectedOpToAssign}` : 'Assign operator'}</span>
            </Button>
          </div>
        )}

        {notConfirmed && isUpcoming && booking.jobId && booking.orderNumber && (
          <SendConfirmationButton
            jobId={booking.jobId}
            orderNumber={booking.orderNumber}
            timezone={orderTz}
            className="rounded-xl"
          />
        )}

        {/* ── Footer: Quick edit | Open order ── */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onQuickEdit?.(booking);
            }}
            className="text-sm font-semibold text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
          >
            Quick edit
          </button>
          {canDelete && booking.jobId && booking.version !== undefined && (
            <button
              type="button"
              onClick={() => setIsDeleteOpen(true)}
              className="inline-flex items-center gap-1 text-sm font-semibold text-red-600 hover:text-red-700 hover:underline cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete</span>
            </button>
          )}
          <Link
            href={`/orders/${booking.orderNumber}?${new URLSearchParams(scheduleReturnParams(board)).toString()}`}
            onClick={() => onOpenChange(false)}
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
          >
            <span>Open order</span>
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </DialogContent>
      {canDelete && booking.jobId && booking.version !== undefined && (
        <DeleteOrderConfirmDialog
          open={isDeleteOpen}
          onOpenChange={setIsDeleteOpen}
          order={{
            jobId: booking.jobId,
            version: booking.version,
            orderNumber: booking.orderNumber,
            customerName: booking.customerName,
          }}
          onDeleted={() => {
            onOpenChange(false);
            router.refresh();
          }}
          onReload={() => router.refresh()}
        />
      )}
    </Dialog>
  );
}
