'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Phone,
  Printer,
  Truck,
  User,
} from 'lucide-react';

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ModalCloseButton } from '@/components/ui/modal-close-button';
import { TicketDetail } from '@/components/tickets/ticket-detail';
import { TicketReviewButton } from '@/components/tickets/ticket-review-button';
import { TicketStatusBadge } from '@/components/tickets/ticket-status-badge';
import type { TicketItem } from '@/features/tickets/types';

interface TicketDrawerProps {
  ticket: TicketItem | null;
  /** Filtered tickets in the current view, enabling Prev/Next and auto-advance on review. */
  tickets?: TicketItem[];
  onSelectTicket?: (id: string) => void;
  onOpenChange: (open: boolean) => void;
}

/**
 * Centered document modal for inspecting and reviewing a work ticket.
 * Desktop/tablet: centered max-w-2xl sheet with keyboard ←/→ queue navigation.
 * Mobile: bottom-anchored sheet with thumb-friendly sticky footer.
 */
export function TicketDrawer({
  ticket,
  tickets = [],
  onSelectTicket,
  onOpenChange,
}: TicketDrawerProps) {
  const currentIndex = ticket ? tickets.findIndex((t) => t.id === ticket.id) : -1;
  const hasQueue = currentIndex !== -1 && tickets.length > 1 && Boolean(onSelectTicket);
  const canPrev = hasQueue && currentIndex > 0;
  const canNext = hasQueue && currentIndex < tickets.length - 1;

  // Find next unreviewed ticket in the current view so Jessie can flow through reviews
  const nextUnreviewedId = (() => {
    if (!ticket || !onSelectTicket) return null;
    const after = tickets.find((t, i) => i > currentIndex && t.state === 'needs_review');
    if (after) return after.id;
    const anyOther = tickets.find((t) => t.id !== ticket.id && t.state === 'needs_review');
    return anyOther?.id ?? null;
  })();

  // Keyboard navigation (← / →) when modal is open
  useEffect(() => {
    if (!ticket || !hasQueue || !onSelectTicket) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        e.preventDefault();
        onSelectTicket(tickets[currentIndex - 1].id);
      } else if (e.key === 'ArrowRight' && currentIndex < tickets.length - 1) {
        e.preventDefault();
        onSelectTicket(tickets[currentIndex + 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ticket, hasQueue, currentIndex, tickets, onSelectTicket]);

  return (
    <Dialog open={ticket !== null} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl lg:max-w-2xl max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-2xl max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0"
      >
        {ticket && (
          <>
            {/* 1. Unified Document Header */}
            <DialogHeader className="shrink-0 gap-0 border-b border-slate-200/80 bg-white px-5 pt-4 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold tracking-tight text-slate-700">
                      {ticket.orderNumber}
                    </span>
                    <TicketStatusBadge state={ticket.state} />
                    {ticket.submittedAt && (
                      <span className="text-xs text-slate-500">
                        Turned in {formatInTimeZone(ticket.submittedAt, ticket.timezone, 'MMM d, h:mm a')}
                      </span>
                    )}
                  </div>

                  <DialogTitle className="mt-1.5 truncate text-base font-bold leading-snug text-slate-900 sm:text-lg">
                    {ticket.customerName}
                  </DialogTitle>

                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {format(parseISO(ticket.serviceDate), 'EEE, MMM d, yyyy')}
                    {ticket.siteAddress && ` · ${ticket.siteAddress}`}
                  </p>
                </div>

                {/* Queue navigation + Close */}
                <div className="flex shrink-0 items-center gap-1.5 print:hidden">
                  {hasQueue && (
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        disabled={!canPrev}
                        onClick={() => canPrev && onSelectTicket?.(tickets[currentIndex - 1].id)}
                        aria-label="Previous ticket"
                        title="Previous ticket (←)"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-white hover:text-slate-900 hover:shadow-2xs disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="select-none px-1.5 text-xs font-semibold tabular-nums text-slate-600">
                        {currentIndex + 1} / {tickets.length}
                      </span>
                      <button
                        type="button"
                        disabled={!canNext}
                        onClick={() => canNext && onSelectTicket?.(tickets[currentIndex + 1].id)}
                        aria-label="Next ticket"
                        title="Next ticket (→)"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-white hover:text-slate-900 hover:shadow-2xs disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  <ModalCloseButton onClick={() => onOpenChange(false)} />
                </div>
              </div>

              {/* Operator, Pump & Pour Type compact strip */}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  <span className="text-slate-400">Operator</span>
                  <span className="font-semibold text-slate-800">{ticket.operatorName}</span>
                  {ticket.operatorPhone && (
                    <a
                      href={`tel:${ticket.operatorPhone}`}
                      className="inline-flex items-center gap-1 text-slate-500 transition-colors hover:text-brand print:hidden"
                      title={`Call ${ticket.operatorName}`}
                    >
                      <Phone className="h-3 w-3" />
                      <span className="hidden sm:inline">{ticket.operatorPhone}</span>
                    </a>
                  )}
                </span>

                {ticket.pumpCode && (
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="h-3.5 w-3.5 text-slate-400" />
                    <span className="text-slate-400">Pump</span>
                    <span className="font-semibold text-slate-800">Pump {ticket.pumpCode}</span>
                  </span>
                )}

                {ticket.pourType && (
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-slate-400" />
                    <span className="font-semibold text-slate-800">{ticket.pourType}</span>
                  </span>
                )}
              </div>
            </DialogHeader>

            {/* 2. Scrollable Document Body */}
            <div className="min-h-0 flex-1 overflow-y-auto bg-white">
              <TicketDetail ticket={ticket} variant="modal" />
            </div>

            {/* 3. Sticky Footer Actions */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-5 py-3 sm:px-6 sm:py-3.5 print:hidden">
              <div className="flex items-center gap-2">
                <Link
                  href={`/orders/${ticket.orderNumber}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-100"
                >
                  <span>Open order</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                </Link>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-100"
                  title="Print or save as PDF"
                >
                  <Printer className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Print / PDF</span>
                </button>
              </div>

              <TicketReviewButton
                ticket={ticket}
                reviewLabel={nextUnreviewedId ? 'Mark reviewed & next' : 'Mark reviewed'}
                onSuccess={(nextState) => {
                  if (nextState === 'reviewed' && nextUnreviewedId && onSelectTicket) {
                    onSelectTicket(nextUnreviewedId);
                  }
                }}
                className="h-9 gap-1.5 px-4 text-xs font-semibold"
              />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
