'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Clock,
  Box,
  Phone,
  MessageSquare,
  ArrowUpRight,
  Pencil,
  Truck,
  User,
  ChevronLeft,
  CalendarDays,
  X,
  CheckCircle2,
  Trash2,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { useEditInUrl } from '@/hooks/use-edit-in-url';
import { readScheduleReturn, scheduleHref } from '@/lib/schedule-return';
import { cn } from '@/lib/utils';
import * as m from 'motion/react-m';
import { CopyButton } from '@/components/ui/copy-button';
import { reportAction } from '@/lib/action-feedback';
import { cancelOrder, updateOrder } from '@/features/orders/server/actions';
import { unfoldSideLabel } from '@/features/orders/constants';
import type { FullOrderData, OrderFormOptions } from '@/features/orders/types';
import { openCall, openText } from '@/lib/reach-out';
import { draftOrderText } from '@/features/sms/templates';
import { formatDuration } from '@/features/orders/duration';
import { OrderTicketCard } from '@/components/tickets/order-ticket-card';
import { OrderCustomerTexts } from '@/components/orders/order-customer-texts';
import { OrderConfirmationCard } from '@/components/orders/order-confirmation-card';
import type { OrderConfirmationStatus } from '@/features/confirmations/server/queries';
import { OrderForm } from '@/components/orders/order-form';
import { useHoldLiveUpdates } from '@/components/providers/live-updates';
import { OrderNotesView } from '@/components/orders/order-notes-card';
import { DeleteOrderConfirmDialog } from '@/components/orders/delete-order-confirm-dialog';
import { useVolumeUnit } from '@/components/providers/volume-unit-provider';
import type { OrderDelivery } from '@/features/notifications/events';
import { ORDER_STATUS_STYLE } from '@/features/orders/statuses';
import { formatExtraItem } from '@/features/orders/extra-items';
import { timezoneShort } from '@/lib/us-timezones';

interface OrderDetailViewProps {
  order: FullOrderData;
  options: OrderFormOptions;
  /** The automatic customer texts for this order. */
  deliveries: OrderDelivery[];
  /** The customer's answer to the confirmation link, if any. */
  confirmation: OrderConfirmationStatus;
  timezone: string;
  /** Opened from the schedule board, so Back goes to the schedule instead of the orders list. */
  cameFromSchedule: boolean;
  /** Owners and admins may delete orders. */
  canDelete: boolean;
}

export function OrderDetailView({
  order,
  options,
  deliveries,
  cameFromSchedule,
  canDelete,
  confirmation,
  timezone,
}: OrderDetailViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // An order in another branch's zone: its times are that zone's local time, so say which.
  const zoneLabel = order.timezone && order.timezone !== timezone ? timezoneShort(order.timezone) : null;
  const [isSaving, startSaving] = useTransition();
  const { isEditing, openEdit, closeEdit } = useEditInUrl();
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const isCancelled = order.status === 'Cancelled';
  // Back to the board it was opened from (an overnight order can be on the next day's); else the order's own day.
  const backToSchedule = scheduleHref(readScheduleReturn(searchParams) ?? { date: order.serviceDateIso });

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  // A newer version of the order starts this view over, which would close these dialogs.
  useHoldLiveUpdates(isCancelOpen || isDeleteOpen);
  const volumeUnit = useVolumeUnit();

  // Pending orders are confirmed by the customer's reply, or here by dispatch when there is no contact.
  const canConfirm = order.status === 'Pending';
  const handleConfirmOrder = () => {
    startSaving(async () => {
      const result = await updateOrder({ id: order.jobId, version: order.version, bookingStatus: 'confirmed' });
      if (!reportAction(result, { entity: 'order', refresh: () => router.refresh() })) return;
      toast.success('Order confirmed', { description: `${order.id} is confirmed.` });
    });
  };

  const handleCancelOrder = () => {
    startSaving(async () => {
      const result = await cancelOrder({ id: order.jobId, version: order.version, reason: cancelReason });
      if (!reportAction(result, { entity: 'order', refresh: () => router.refresh() })) return;
      setIsCancelOpen(false);
      setCancelReason('');
      toast.success('Order cancelled', { description: `${order.id} is cancelled and its pump and operator are free.` });
    });
  };

  // Texts and calls open the phone's own apps.
  const contactPerson = {
    recipient: 'contact' as const,
    recipientId: order.contactId ?? '',
    name: order.customerContact,
    phone: order.customerPhone,
  };
  const operatorPerson = {
    recipient: 'operator' as const,
    recipientId: order.operatorId ?? '',
    name: order.assignedOperator,
    phone: order.operatorPhone,
  };
  const orderDraft = (recipient: 'contact' | 'operator', name: string) =>
    draftOrderText(recipient, name, {
      orderNumber: order.id,
      customer: order.customer,
      serviceDate: order.serviceDate,
      pourTime: order.pourTime,
      siteAddress: order.jobSiteAddress,
    });

  // Edit order: the same form as New order. A cancelled order has no Edit button, so no form either.
  if (isEditing && !isCancelled) {
    return (
      <OrderForm
        options={options}
        todayIso={order.serviceDateIso}
        order={order}
        onClose={closeEdit}
      />
    );
  }

  // ═════════════════════════════════════════════════════════════════════════
  // ── VIEW 2: NORMAL ORDER DOSSIER (Overview & Work Ticket) ──
  // ═════════════════════════════════════════════════════════════════════════
  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full space-y-5">
      {/* ── 1. Top Links: back to where the dispatcher came from, and the order's day on the schedule ── */}
      <div className="flex items-center justify-between text-xs">
        <Link
          href={cameFromSchedule ? backToSchedule : '/orders'}
          className="text-brand hover:underline font-semibold inline-flex items-center gap-1 transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>{cameFromSchedule ? 'Back to schedule' : 'Back to orders'}</span>
        </Link>

        {/* A cancelled order is no longer on the schedule. */}
        {!isCancelled && !cameFromSchedule && (
          <Link
            href={backToSchedule}
            className="text-slate-500 hover:text-slate-900 transition-colors font-medium inline-flex items-center gap-1"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            <span>View on schedule</span>
          </Link>
        )}
      </div>

      {/* ── 2. Header: Title + Status + Subtitle + Action Buttons ── */}
      {/* The title keeps a readable width: when the buttons don't fit beside it, they move to their own line. */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 grow basis-full sm:basis-md">
          <div className="flex items-center gap-x-3 gap-y-1.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              {order.id} · {order.customer}
            </h1>
            {/* A new status pops in, so the dispatcher sees the change took. */}
            <m.span
              key={order.status}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 22 }}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border',
                ORDER_STATUS_STYLE[order.status].badge
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full shrink-0',
                  ORDER_STATUS_STYLE[order.status].dot
                )}
              />
              <span>{order.status}</span>
            </m.span>
          </div>

          <p className="text-xs sm:text-sm text-slate-500 mt-1 font-medium">
            {[order.pourType, order.locationCity, order.serviceDate].filter(Boolean).join(' · ')}
          </p>
          {order.createdByName && (
            <p className="text-xs text-slate-500 mt-0.5">
              Created by <span className="font-semibold text-slate-700">{order.createdByName}</span>
            </p>
          )}
        </div>

        {/* Action buttons. Phone: one row of equal buttons with short names. Wider: the full names. */}
        <div className="grid w-full auto-cols-fr grid-flow-col gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2.5">
          {canConfirm && (
            <Button
              type="button"
              disabled={isSaving}
              aria-label="Mark confirmed"
              onClick={handleConfirmOrder}
              className="h-10 px-1.5 sm:h-9 sm:px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold gap-1.5 shadow-2xs cursor-pointer transition-all active:scale-98"
            >
              <CheckCircle2 className="size-3.5 sm:size-4" />
              <span className="sm:hidden">Confirm</span>
              <span className="hidden sm:inline">Mark confirmed</span>
            </Button>
          )}
          {canDelete && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsDeleteOpen(true)}
              className="h-10 px-1.5 sm:h-9 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold text-red-600 hover:bg-red-50 gap-1.5 cursor-pointer"
            >
              <Trash2 className="size-3.5 sm:size-4" />
              <span>Delete</span>
            </Button>
          )}
          {!isCancelled && (
            <>
              <Button
                type="button"
                variant="outline"
                aria-label="Cancel order"
                onClick={() => setIsCancelOpen(true)}
                className="h-10 px-1.5 sm:h-9 sm:px-3.5 rounded-lg border-slate-200 text-xs sm:text-sm font-semibold text-red-600 hover:bg-red-50 gap-1.5 shadow-2xs cursor-pointer transition-all active:scale-98"
              >
                <X className="size-3.5 sm:size-4" />
                <span className="sm:hidden">Cancel</span>
                <span className="hidden sm:inline">Cancel order</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                aria-label="Edit order"
                onClick={openEdit}
                className="h-10 px-1.5 sm:h-9 sm:px-3.5 rounded-lg border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 gap-1.5 shadow-2xs cursor-pointer transition-all active:scale-98"
              >
                <Pencil className="size-3.5 sm:size-4 text-slate-500" />
                <span className="sm:hidden">Edit</span>
                <span className="hidden sm:inline">Edit order</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════════ */}
      {/* ── TAB 2: OVERVIEW ── */}
      {/* ═════════════════════════════════════════════════════════════════════════ */}
      {(
        <div className="space-y-5">
          {/* 4 Summary Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* Metric 1: Arrive by */}
            <div className="p-4 rounded-xl border border-slate-200/90 bg-white shadow-2xs flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0 text-slate-500">
                <Clock className="h-5 w-5 text-slate-600" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Arrive by</div>
                <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums">
                  {order.arriveBy}
                  <ZoneLabel zone={zoneLabel} />
                </div>
              </div>
            </div>

            {/* Metric 2: Pour time */}
            <div className="p-4 rounded-xl border border-slate-200/90 bg-white shadow-2xs flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-brand-light border border-brand/20 flex items-center justify-center shrink-0 text-brand">
                <Clock className="h-5 w-5 text-brand" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Pour time</div>
                <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums">
                  {order.pourTime}
                  <ZoneLabel zone={zoneLabel} />
                </div>
              </div>
            </div>

            {/* Metric 3: Estimated on-site end */}
            <div className="p-4 rounded-xl border border-slate-200/90 bg-white shadow-2xs flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0 text-slate-500">
                <Clock className="h-5 w-5 text-slate-600" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Estimated on-site end</div>
                <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums">
                  {order.endsNextDay ?? order.estimatedEnd}
                  <ZoneLabel zone={zoneLabel} />
                </div>
              </div>
            </div>

            {/* Metric 4: Planned volume */}
            <div className="p-4 rounded-xl border border-slate-200/90 bg-white shadow-2xs flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-brand-light border border-brand/20 flex items-center justify-center shrink-0 text-brand">
                <Box className="h-5 w-5 text-brand" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-500">Planned volume</div>
                <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums">
                  {order.volumeYards > 0 ? volumeUnit.format(order.volumeYards) : 'Not set'}
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left Column: Job details */}
            <div className="p-5 rounded-2xl border border-slate-200/90 bg-white shadow-xs space-y-4">
              <h2 className="text-sm font-bold text-slate-900">Job details</h2>

              <div className="divide-y divide-slate-100 text-xs">
                {/* Customer */}
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium w-36 shrink-0">Customer</span>
                  <Link
                    href={`/customers/${order.customerId}`}
                    className="font-bold text-brand hover:underline inline-flex items-center gap-1 text-right"
                  >
                    <span>{order.customer}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {/* Job site */}
                <div className="py-2.5 flex items-start justify-between gap-4">
                  <span className="text-slate-500 font-medium w-36 shrink-0 pt-0.5">Job site</span>
                  <div className="flex min-w-0 flex-col items-end text-right">
                    <div className="font-semibold text-slate-900">{order.jobSiteAddress}</div>
                    <div className="text-slate-500 text-[11px]">{order.jobSiteCityZip}</div>
                    {order.linesOnSite && (
                      <div className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-red-600">
                        <Zap className="h-3.5 w-3.5 shrink-0" />
                        <span>Power lines on site</span>
                      </div>
                    )}
                    <a
                      href={order.directionsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brand hover:underline font-semibold text-[11px] inline-flex items-center gap-0.5 mt-1"
                    >
                      <span>Directions</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {/* Customer contact */}
                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
                  <span className="text-slate-500 font-medium shrink-0">Customer contact</span>
                  <div className="flex items-center justify-between sm:justify-end gap-3 min-w-0">
                    <div className="text-left sm:text-right min-w-0">
                      <div className="font-semibold text-slate-900 whitespace-nowrap">{order.customerContact}</div>
                      {order.customerPhone && (
                        <div className="flex items-center gap-1 text-slate-500 text-[11px] font-mono whitespace-nowrap sm:justify-end">
                          <span>{order.customerPhone}</span>
                          <CopyButton value={order.customerPhone} label="Phone" />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {order.customerPhone && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openCall(contactPerson)}
                          className="h-7 px-2.5 text-xs font-semibold text-slate-700 hover:bg-brand-light hover:text-brand hover:border-brand/30 gap-1 rounded-lg border-slate-200 cursor-pointer shadow-2xs transition-colors shrink-0"
                        >
                          <Phone className="h-3 w-3 text-brand" />
                          <span>Call</span>
                        </Button>
                      )}
                      {order.customerPhone && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openText({ ...contactPerson, draft: orderDraft('contact', contactPerson.name) })}
                          className="h-7 px-2.5 text-xs font-semibold text-slate-700 hover:bg-brand-light hover:text-brand hover:border-brand/30 gap-1 rounded-lg border-slate-200 cursor-pointer shadow-2xs transition-colors shrink-0"
                        >
                          <MessageSquare className="h-3 w-3 text-brand" />
                          <span>Text</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Job name */}
                {order.jobName && (
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <span className="text-slate-500 font-medium w-36 shrink-0">Job name</span>
                    <span className="font-semibold text-slate-900 text-right">{order.jobName}</span>
                  </div>
                )}

                {/* Pour type */}
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium w-36 shrink-0">Pour type</span>
                  <span className="font-semibold text-slate-900 text-right">{order.pourType}</span>
                </div>

                {/* Pipe fitting size: Pipe Fill orders only */}
                {order.pipeFittingSize && (
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <span className="text-slate-500 font-medium w-36 shrink-0">Pipe fitting size</span>
                    <span className="font-semibold text-slate-900 text-right">{order.pipeFittingSize}</span>
                  </div>
                )}

                {/* Minimum pump size */}
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium w-36 shrink-0">Minimum pump size</span>
                  <span className="font-semibold text-slate-900 text-right">{order.pumpRequested || 'Not set'}</span>
                </div>

                {/* Unfold side */}
                {order.unfoldSide && (
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <span className="text-slate-500 font-medium w-36 shrink-0">Unfold side</span>
                    <span className="font-semibold text-slate-900 text-right">{unfoldSideLabel(order.unfoldSide)}</span>
                  </div>
                )}

                {/* Travel, from Google when the order was saved */}
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium w-36 shrink-0">Travel to job</span>
                  <span className="font-semibold text-slate-900 text-right">{order.travelMinutes > 0 ? formatDuration(order.travelMinutes) : 'Not known'}</span>
                </div>

                {/* Concrete supplier */}
                {order.supplierName && (
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <span className="text-slate-500 font-medium w-36 shrink-0">Concrete supplier</span>
                    <span className="font-semibold text-slate-900 text-right">{order.supplierName}</span>
                  </div>
                )}

                {/* Maximum pump size */}
                {order.maxPumpSize && (
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <span className="text-slate-500 font-medium w-36 shrink-0">Maximum pump size</span>
                    <span className="font-semibold text-slate-900 text-right">{order.maxPumpSize}</span>
                  </div>
                )}

                {/* Purchase order */}
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium w-36 shrink-0">Purchase order</span>
                  <span className="font-semibold text-slate-900 text-right">{order.purchaseOrder}</span>
                </div>
              </div>

              {/* Extra equipment and supplies */}
              {order.extraItems.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-800">Extra equipment &amp; supplies</div>
                  <ul className="text-xs text-slate-600 font-medium space-y-0.5">
                    {order.extraItems.map((item, index) => (
                      <li key={index}>{formatExtraItem(item)}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Order notes, each labelled with who sees it */}
              <OrderNotesView
                jobsiteInstructions={order.siteInstructions}
                customerNote={order.customerNotes}
                dispatchNote={order.internalNote}
              />
            </div>

            {/* Right Column: Pump & Operator + Work ticket & billing */}
            <div className="space-y-5">
              {/* Pump & operator */}
              <div className="p-5 rounded-2xl border border-slate-200/90 bg-white shadow-xs space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Pump & operator</h2>

                <div className="space-y-3 text-xs">
                  {/* Assigned pump */}
                  <div className="py-2 px-0.5 flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                    <span className="text-slate-500 font-medium shrink-0">Assigned pump</span>
                    <div className="flex items-center gap-2 text-right">
                      <Truck className="h-4 w-4 text-slate-400 shrink-0" />
                      <div className="whitespace-nowrap">
                        <span className="font-bold text-slate-900">{order.assignedPumpCode}</span>
                        <span className="text-slate-500 text-[11px] ml-1.5 font-normal">
                          {order.assignedPumpType}
                        </span>
                      </div>
                    </div>
                  </div>

                  {order.secondOperatorName && (
                    <div className="py-2.5 flex items-center justify-between gap-4 text-xs border-b border-slate-100">
                      <span className="text-slate-500 font-medium w-36 shrink-0">Additional operator</span>
                      <span className="font-semibold text-slate-900 text-right">{order.secondOperatorName}</span>
                    </div>
                  )}

                  {/* Operator Highlight Box */}
                  <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-full bg-white border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs text-brand font-bold text-xs">
                        <User className="h-5 w-5 text-brand" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-slate-400">Assigned operator</div>
                        <div className="font-bold text-slate-900 text-sm whitespace-nowrap truncate">{order.assignedOperator}</div>
                        {order.operatorPhone ? (
                          <div className="flex items-center gap-1 text-slate-500 text-xs font-mono whitespace-nowrap">
                            <span>{order.operatorPhone}</span>
                            <CopyButton value={order.operatorPhone} label="Phone" />
                          </div>
                        ) : (
                          <div className="text-amber-600 text-xs font-medium">No phone listed</div>
                        )}
                        {order.dispatchStatus === 'acknowledged' && (
                          <div className="mt-0.5 text-xs font-medium text-emerald-700">
                            Acknowledged{order.acknowledgedAt ? ` ${order.acknowledgedAt}` : ''}
                          </div>
                        )}
                        {order.dispatchStatus === 'dispatched' && (
                          <div className="mt-0.5 text-xs font-medium text-slate-500">Dispatched, not acknowledged yet</div>
                        )}
                      </div>
                    </div>

                    {order.operatorPhone && (
                      <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openCall(operatorPerson)}
                          className="h-8 px-3 text-xs font-semibold text-slate-700 hover:bg-brand-light hover:text-brand hover:border-brand/30 gap-1.5 rounded-lg border-slate-200 cursor-pointer shadow-2xs transition-colors shrink-0"
                        >
                          <Phone className="h-3.5 w-3.5 text-brand" />
                          <span>Call</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openText({ ...operatorPerson, draft: orderDraft('operator', operatorPerson.name) })}
                          className="h-8 px-3 text-xs font-semibold text-slate-700 hover:bg-brand-light hover:text-brand hover:border-brand/30 gap-1.5 rounded-lg border-slate-200 cursor-pointer shadow-2xs transition-colors shrink-0"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-brand" />
                          <span>Text</span>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Work Ticket */}
              <OrderTicketCard ticket={order.ticket} />

              {/* Customer confirmation link: status and "send now" */}
              <OrderConfirmationCard
                jobId={order.jobId}
                orderNumber={order.id}
                status={order.status}
                serviceDateIso={order.serviceDateIso}
                pourTime={order.pourTime}
                timezone={timezone}
                confirmation={confirmation}
              />

              {/* Automatic customer texts */}
              <OrderCustomerTexts deliveries={deliveries} />

              {/* Billing */}
              <div className="p-5 rounded-2xl border border-slate-200/90 bg-white shadow-xs space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Billing</h2>

                <div className="divide-y divide-slate-100 text-xs">
                  {/* Billing service */}
                  {order.billingService && (
                    <div className="py-2.5 flex items-center justify-between gap-4">
                      <span className="text-slate-500 font-medium w-36 shrink-0">Billing service</span>
                      <span className="font-semibold text-slate-900 text-right">{order.billingService}</span>
                    </div>
                  )}

                  {/* Collect on delivery */}
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <span className="text-slate-500 font-medium w-36 shrink-0">Collect on delivery</span>
                    <span className="font-semibold text-slate-900 text-right">
                      {order.collectOnDelivery ? 'Yes' : 'No'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Dialog: Cancel order ── */}
      <Dialog open={isCancelOpen} onOpenChange={setIsCancelOpen}>
        <DialogContent className="sm:max-w-[430px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl space-y-4">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">
              Cancel {order.id}?
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            The order for {order.customer} stays on file as cancelled. Its pump and operator are freed up.
          </p>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              Reason <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <Input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Customer postponed the pour"
              className="h-10 text-sm text-slate-900 border-slate-200"
            />
          </div>
          <div className="pt-1 flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCancelOpen(false)}
              className="h-9 px-4 text-xs font-semibold cursor-pointer"
            >
              Keep order
            </Button>
            <Button
              type="button"
              disabled={isSaving}
              onClick={handleCancelOrder}
              className="h-9 px-4 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
            >
              {isSaving ? 'Cancelling...' : 'Cancel order'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <DeleteOrderConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        order={{ jobId: order.jobId, version: order.version, orderNumber: order.id, customerName: order.customer }}
        onDeleted={() => router.push(cameFromSchedule ? backToSchedule : '/orders')}
        onReload={() => router.refresh()}
      />
    </div>
  );
}

/** "CT" after a time, for an order whose zone is not the office's. */
function ZoneLabel({ zone }: { zone: string | null }) {
  if (!zone) return null;
  return <span className="ml-1 text-xs font-bold uppercase text-slate-500">{zone}</span>;
}
