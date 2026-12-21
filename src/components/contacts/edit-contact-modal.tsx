'use client';

import { ContactForm } from '@/components/contacts/contact-form';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ContactItem } from '@/features/crm/types';

interface EditContactModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact: ContactItem;
}

export function EditContactModal({ open, onOpenChange, contact }: EditContactModalProps) {
  const close = () => onOpenChange(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent fullScreenOnMobile className="max-w-md p-6 rounded-2xl bg-white shadow-xl border-slate-200">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-slate-900 tracking-tight">Edit Contact</DialogTitle>
          <p className="text-xs text-slate-500 mt-1">
            Update personal information, roles, and status for {contact.name}.
          </p>
        </DialogHeader>
        <ContactForm
          contact={contact}
          customerOptions={contact.linkedAccounts.map((a) => ({ value: a.customerId, label: a.customerName }))}
          onSaved={close}
          onCancel={close}
        />
      </DialogContent>
    </Dialog>
  );
}
