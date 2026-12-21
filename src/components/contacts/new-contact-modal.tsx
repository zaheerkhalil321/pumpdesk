'use client';

import { ContactForm } from '@/components/contacts/contact-form';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { CustomerOption } from '@/features/crm/types';

interface NewContactModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerOptions: CustomerOption[];
  /** Roles ticked when the form opens. Defaults to Primary contact. */
  defaultRoles?: string[];
}

export function NewContactModal({ open, onOpenChange, customerOptions, defaultRoles }: NewContactModalProps) {
  const close = () => onOpenChange(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent fullScreenOnMobile className="max-w-md p-6 rounded-2xl bg-white shadow-xl border-slate-200">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-slate-900 tracking-tight">Add New Contact</DialogTitle>
          <p className="text-xs text-slate-500 mt-1">Create a field supervisor, superintendent, or billing contact.</p>
        </DialogHeader>
        <ContactForm customerOptions={customerOptions} defaultRoles={defaultRoles} onSaved={close} onCancel={close} />
      </DialogContent>
    </Dialog>
  );
}
