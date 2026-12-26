'use client';

import { format, parseISO } from 'date-fns';
import { AlertTriangle, Banknote, ChevronRight, FileCheck, PenLine } from 'lucide-react';

import { useVolumeUnit } from '@/components/providers/volume-unit-provider';
import { TicketStatusBadge } from '@/components/tickets/ticket-status-badge';
import type { TicketItem } from '@/features/tickets/types';
import { cn } from '@/lib/utils';

interface TicketsTableProps {
  tickets: TicketItem[];
  onOpen: (ticket: TicketItem) => void;
}

// On narrower screens the lesser columns step aside, so the status is never pushed out of view. The ticket itself shows them all.
const FROM_XL = 'hidden xl:table-cell';
const FROM_WIDE = 'hidden min-[1400px]:table-cell';

const day = (iso: string) => format(parseISO(iso), 'MMM d');

/** The tickets as a table on wide screens and as cards on phones. A row or card opens the ticket modal. */
export function TicketsTable({ tickets, onOpen }: TicketsTableProps) {
  const volume = useVolumeUnit();
  const volumeHeading = volume.unit === 'meters' ? 'Meters' : 'Yards';

  return (
    <>
      {/* Phones: one card per ticket */}
      <ul className="space-y-2 md:hidden">
        {tickets.map((t) => {
          const isOver = t.yardsPumped !== null && t.estimatedYards > 0 && t.yardsPumped > t.estimatedYards;
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onOpen(t)}
                className={cn(
                  'w-full cursor-pointer rounded-xl border bg-white p-3.5 text-left shadow-2xs transition-colors hover:border-brand/40',
                  t.state === 'needs_review' ? 'border-amber-200' : 'border-slate-200/90',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{t.customerName}</p>
                    <p className="truncate text-xs text-slate-500">
                      {t.orderNumber} · {day(t.serviceDate)}
                    </p>
                  </div>
                  <TicketStatusBadge state={t.state} cancelled={t.orderCancelled} />
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                  <span className="min-w-0">
                    <span className="block text-[10px] text-slate-400">Operator</span>
                    <span className="block truncate font-semibold text-slate-700">{t.operatorName}</span>
                  </span>
                  <span>
                    <span className="block text-[10px] text-slate-400">{volumeHeading}</span>
                    <span className={cn('block font-semibold tabular-nums', isOver ? 'text-amber-700' : 'text-slate-700')}>
                      {t.yardsPumped === null ? '—' : `${t.yardsPumped}`}
                    </span>
                  </span>
                  <span>
                    <span className="block text-[10px] text-slate-400">Pump hrs</span>
                    <span className="block font-semibold tabular-nums text-slate-700">{t.pumpHours ?? '—'}</span>
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {/* Wider screens: a table, in the same text sizes as the other directories */}
      <div className="hidden overflow-x-auto rounded-2xl border border-slate-200/90 bg-white shadow-xs md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 font-semibold whitespace-nowrap text-slate-500 select-none">
              <th className="py-3 pr-3 pl-5">Date</th>
              <th className="px-2 py-3 xl:px-3">Order</th>
              <th className="px-2 py-3 xl:px-3">Customer &amp; site</th>
              <th className="px-2 py-3 xl:px-3">Operator &amp; pump</th>
              <th className="px-2 py-3 xl:px-3 text-right">{volumeHeading}</th>
              <th className={cn('px-2 py-3 xl:px-3 text-right', FROM_XL)}>Pump hrs</th>
              <th className={cn('px-2 py-3 xl:px-3 text-center', FROM_WIDE)}>Payment</th>
              <th className={cn('px-2 py-3 xl:px-3 text-center', FROM_XL)}>Signed</th>
              <th className="px-2 py-3 xl:px-3">Status</th>
              <th className={cn('w-8 py-3 pr-4 pl-1', FROM_XL)} aria-label="Open" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tickets.map((t) => {
              const isOver =
                t.yardsPumped !== null && t.estimatedYards > 0 && t.yardsPumped > t.estimatedYards;
              const pumpedDisplay = t.yardsPumped === null ? '—' : `${t.yardsPumped}`;
              const estDisplay = t.estimatedYards > 0 ? `${t.estimatedYards}` : null;

              return (
                <tr
                  key={t.id}
                  onClick={() => onOpen(t)}
                  className={cn(
                    'group cursor-pointer transition-colors hover:bg-slate-50/70',
                    t.state === 'needs_review' && 'bg-amber-50/30',
                  )}
                >
                  <td className="whitespace-nowrap py-3.5 pr-3 pl-5 font-semibold text-slate-900">{day(t.serviceDate)}</td>
                  <td className="whitespace-nowrap px-2 py-3.5 xl:px-3 font-semibold text-brand underline underline-offset-2">
                    {t.orderNumber}
                  </td>
                  <td className="max-w-40 px-2 py-3.5 xl:max-w-64 xl:px-3">
                    <p className="truncate leading-tight font-semibold text-slate-900">{t.customerName}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">{t.siteAddress || '—'}</p>
                  </td>
                  <td className="px-2 py-3.5 xl:px-3">
                    <p className="truncate leading-tight font-semibold text-slate-900">{t.operatorName}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{t.pumpCode ? `Pump ${t.pumpCode}` : 'No pump'}</p>
                  </td>
                  <td className="whitespace-nowrap px-2 py-3.5 xl:px-3 text-right tabular-nums">
                    <span className={cn('font-semibold', isOver ? 'text-amber-700' : 'text-slate-900')}>
                      {pumpedDisplay}
                    </span>
                    {estDisplay !== null && <span className="text-slate-400"> / {estDisplay}</span>}
                  </td>
                  <td className={cn('whitespace-nowrap px-2 py-3.5 xl:px-3 text-right font-semibold tabular-nums text-slate-900', FROM_XL)}>
                    {t.pumpHours ?? '—'}
                  </td>
                  <td className={cn('px-2 py-3.5 xl:px-3 text-center', FROM_WIDE)}>
                    {t.paymentMethod === 'cash' ? (
                      <span title="Cash payment" className="inline-flex justify-center align-middle">
                        <Banknote className="h-4 w-4 text-emerald-600" aria-label="Cash payment" />
                      </span>
                    ) : t.paymentMethod === 'check' ? (
                      <span title={t.checkNumber ? `Check #${t.checkNumber}` : 'Check payment'} className="inline-flex justify-center align-middle">
                        <FileCheck className="h-4 w-4 text-brand" aria-label="Check payment" />
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className={cn('px-2 py-3.5 xl:px-3 text-center', FROM_XL)}>
                    {t.hasSignature ? (
                      <PenLine className="mx-auto h-4 w-4 text-emerald-600" aria-label="Signed" />
                    ) : !t.signatureRequired ? (
                      <span title="This customer does not sign work tickets" className="text-slate-300">
                        —
                      </span>
                    ) : t.state === 'needs_review' ? (
                      <span title="Not signed by customer" className="inline-flex justify-center align-middle">
                        <AlertTriangle className="h-4 w-4 text-amber-500" aria-label="Unsigned" />
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-2 py-3.5 xl:px-3">
                    <TicketStatusBadge state={t.state} cancelled={t.orderCancelled} className="text-xs" />
                  </td>
                  <td className={cn('py-3.5 pr-4 pl-1 text-slate-300 transition-colors group-hover:text-brand', FROM_XL)}>
                    <ChevronRight className="h-4 w-4" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
