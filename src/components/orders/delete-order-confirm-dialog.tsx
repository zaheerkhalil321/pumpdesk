'use client';

import { useEffect, useState, useTransition } from 'react';
import { TriangleAlert, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { reportAction } from '@/lib/action-feedback';
import { deleteOrder, getOrderWork } from '@/features/orders/server/actions';

interface DeleteOrderConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: { jobId: string; version: number; orderNumber: string; customerName: string };
  /** Runs after the order is deleted, e.g. to leave its page. */
  onDeleted: () => void;
  onReload: () => void;
}

/** Delete order (owners and admins). It disappears from PumpDesk; a hidden copy stays for the records. */
export function DeleteOrderConfirmDialog({ open, onOpenChange, order, onDeleted, onReload }: DeleteOrderConfirmDialogProps) {
  const [isDeleting, startDeleting] = useTransition();
  // Set when an operator is working on this order right now (tapped a step, ticket not sent).
  const [work, setWork] = useState<{ operatorName: string; where: string; since: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    let current = true;
    void getOrderWork({ id: order.jobId }).then((result) => {
      if (current) setWork(result.ok ? result.data : null);
    });
    return () => {
      current = false;
      setWork(null);
    };
  }, [open, order.jobId]);

  const handleDelete = () =>
    startDeleting(async () => {
      const result = await deleteOrder({ id: order.jobId, version: order.version });
      if (!reportAction(result, { entity: 'order', refresh: onReload })) return;
      toast.success('Order deleted', { description: `${order.orderNumber} for ${order.customerName} is deleted.` });
      onOpenChange(false);
      onDeleted();
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[430px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl space-y-4">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight inline-flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-red-600" />
            Delete {order.orderNumber}?
          </DialogTitle>
        </DialogHeader>
        {work && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            <TriangleAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            <p>
              <span className="font-semibold">
                {work.operatorName} is working on this job right now
              </span>{' '}
              ({work.where} since {work.since}). Deleting it stops their work ticket, so this pour can&apos;t be billed
              from it.
            </p>
          </div>
        )}
        <p className="text-sm text-slate-600">
          The order for {order.customerName} will be removed from the schedule, the orders list and search. If it
          hasn&apos;t happened yet, its pump and operator are freed up. This can&apos;t be undone here.
        </p>
        <div className="pt-1 flex items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-9 px-4 text-xs font-semibold cursor-pointer"
          >
            Keep order
          </Button>
          <Button
            type="button"
            disabled={isDeleting}
            onClick={handleDelete}
            className="h-9 px-4 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
          >
            {isDeleting ? 'Deleting...' : work ? 'Delete anyway' : 'Delete order'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
