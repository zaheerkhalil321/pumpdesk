'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { deleteCustomer, updateCustomer } from '@/features/crm/server/actions';
import type { CustomerDetail } from '@/features/crm/types';
import { reportAction } from '@/lib/action-feedback';

interface DeleteCustomerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: CustomerDetail;
  /** Orders booked for this customer. A customer with orders is marked Inactive instead. */
  orderCount: number;
}

/**
 * Delete customer (owners and admins). Only a customer with no orders can be deleted;
 * one with orders is offered "Mark inactive" so its old jobs keep their history.
 */
export function DeleteCustomerDialog({ open, onOpenChange, customer, orderCount }: DeleteCustomerDialogProps) {
  const router = useRouter();
  const [isSaving, startSaving] = useTransition();
  const hasOrders = orderCount > 0;

  const handleDelete = () =>
    startSaving(async () => {
      const result = await deleteCustomer({ id: customer.id });
      if (!reportAction(result, { entity: 'customer', refresh: () => router.refresh() })) return;
      toast.success('Customer deleted', { description: customer.name });
      onOpenChange(false);
      router.push('/customers');
    });

  const handleMarkInactive = () =>
    startSaving(async () => {
      const result = await updateCustomer({
        id: customer.id,
        version: customer.version,
        businessName: customer.name,
        phone: customer.phone,
        email: customer.email,
        extraEmails: customer.extraEmails,
        addressLine1: customer.addressLine1,
        city: customer.city,
        state: customer.state,
        postalCode: customer.postalCode,
        latitude: customer.latitude,
        longitude: customer.longitude,
        billingSameAsAddress: customer.billingSameAsAddress,
        billingAddressLine1: customer.billingAddressLine1,
        billingCity: customer.billingCity,
        billingState: customer.billingState,
        billingPostalCode: customer.billingPostalCode,
        status: 'inactive',
      });
      if (!reportAction(result, { entity: 'customer', refresh: () => router.refresh() })) return;
      toast.success('Customer marked inactive', { description: `${customer.name} won't show when booking new orders.` });
      onOpenChange(false);
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl space-y-4">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight inline-flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-red-600" />
            {hasOrders ? `${customer.name} has orders` : `Delete ${customer.name}?`}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-slate-600">
          {hasOrders
            ? `This customer has ${orderCount} ${orderCount === 1 ? 'order' : 'orders'}, so it can't be deleted without losing that history. Mark it Inactive instead: it won't show when booking new orders, and its old orders stay as they are.`
            : 'The customer will be removed from PumpDesk, along with its job sites. This can’t be undone here.'}
        </p>
        <div className="pt-1 flex items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-9 px-4 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </Button>
          {hasOrders ? (
            customer.status === 'Active' && (
              <Button
                type="button"
                disabled={isSaving}
                onClick={handleMarkInactive}
                className="h-9 px-4 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
              >
                {isSaving ? 'Saving...' : 'Mark inactive'}
              </Button>
            )
          ) : (
            <Button
              type="button"
              disabled={isSaving}
              onClick={handleDelete}
              className="h-9 px-4 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
            >
              {isSaving ? 'Deleting...' : 'Delete customer'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
