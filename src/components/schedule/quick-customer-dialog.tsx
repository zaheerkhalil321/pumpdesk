'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';

import { DuplicateCustomerAlert } from '@/components/customers/duplicate-customer-alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { createCustomer } from '@/features/crm/server/actions';
import { findSameNameCustomer } from '@/features/crm/duplicates';
import { reportAction } from '@/lib/action-feedback';

const quickCustomerSchema = z.object({
  businessName: z.string().trim().min(1, 'Company name is required').max(120, 'Keep this under 120 characters'),
  phone: z.string(),
  email: z.string(),
});

type QuickCustomerValues = z.infer<typeof quickCustomerSchema>;

interface QuickCustomerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the saved customer so the order form can pick it. */
  onCreated: (customer: { id: string; name: string }) => void;
  onReload: () => void;
  /** The customers the form already knows, to warn before adding a second one with the same name. */
  customers: readonly { id: string; name: string }[];
}

/** Adds a customer without leaving the New order form, so nothing typed there is lost. */
export function QuickCustomerDialog({ open, onOpenChange, onCreated, onReload, customers }: QuickCustomerDialogProps) {
  const [sameName, setSameName] = useState<{ id: string; name: string } | null>(null);
  // Set once the user chose "Create a new one", so the name isn't flagged again.
  const [sameNameOk, setSameNameOk] = useState(false);
  // True when the alert came from pressing Add customer, so "Create a new one" saves straight away.
  const [sameNameOnSave, setSameNameOnSave] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<QuickCustomerValues>({
    resolver: zodResolver(quickCustomerSchema),
    defaultValues: { businessName: '', phone: '', email: '' },
  });

  const close = (next: boolean) => {
    if (!next && isSubmitting) return;
    if (!next) {
      reset();
      setSameName(null);
      setSameNameOk(false);
    }
    onOpenChange(next);
  };

  const save = async (values: QuickCustomerValues, allowSameName: boolean) => {
    if (!allowSameName && !sameNameOk) {
      const existing = findSameNameCustomer(values.businessName, customers);
      if (existing) {
        setSameNameOnSave(true);
        setSameName({ id: existing.id, name: existing.name });
        return;
      }
    }
    const result = await createCustomer({
      businessName: values.businessName,
      phone: values.phone,
      email: values.email,
    });
    if (!result.ok) {
      if (result.fieldErrors?.phone?.[0]) setError('phone', { message: result.fieldErrors.phone[0] });
      else if (result.fieldErrors?.email?.[0]) setError('email', { message: result.fieldErrors.email[0] });
      else reportAction(result, { entity: 'customer' });
      return;
    }
    toast.success('Customer added', { description: values.businessName.trim() });
    onCreated({ id: result.data.id, name: values.businessName.trim() });
    onReload();
    close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent fullScreenOnMobile className="sm:max-w-[420px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">New customer</DialogTitle>
          <p className="text-xs text-slate-500">Your order stays open. You can add more details later.</p>
        </DialogHeader>

        <form
          noValidate
          onSubmit={(e) => {
            // This dialog sits inside the order form, so keep the submit from reaching it.
            e.stopPropagation();
            void handleSubmit((values) => save(values, false))(e);
          }}
          className="space-y-3.5"
        >
          <fieldset disabled={isSubmitting} className="space-y-3.5 min-w-0 border-0 p-0 m-0">
          <FormField id="quick-customer-name" label="Company name" error={errors.businessName?.message}>
            <Input
              id="quick-customer-name"
              autoFocus
              className="h-10 text-sm"
              {...register('businessName', {
                onChange: () => {
                  setSameName(null);
                  setSameNameOk(false);
                },
                // Warn as soon as the name box is left, before the rest is filled in.
                onBlur: (e) => {
                  if (sameNameOk) return;
                  const existing = findSameNameCustomer(e.target.value, customers);
                  setSameNameOnSave(false);
                  setSameName(existing ? { id: existing.id, name: existing.name } : null);
                },
              })}
            />
          </FormField>
          {sameName && (
            <DuplicateCustomerAlert
              existing={sameName}
              disabled={isSubmitting}
              onUseExisting={() => {
                onCreated(sameName);
                close(false);
              }}
              onCreateAnyway={() => {
                setSameName(null);
                setSameNameOk(true);
                if (sameNameOnSave) void handleSubmit((values) => save(values, true))();
              }}
            />
          )}
          <FormField id="quick-customer-phone" label="Phone" error={errors.phone?.message}>
            <Controller
              control={control}
              name="phone"
              render={({ field }) => (
                <PhoneInput
                  id="quick-customer-phone"
                  value={field.value ?? ''}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.phone?.message}
                  className="h-10 text-sm"
                />
              )}
            />
          </FormField>
          <FormField id="quick-customer-email" label="Email" error={errors.email?.message}>
            <Input id="quick-customer-email" type="email" className="h-10 text-sm" {...register('email')} />
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" className="h-9 px-4 text-xs font-semibold" disabled={isSubmitting} onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" size="sm" disabled={isSubmitting} className="h-9 px-5 text-xs font-semibold gap-1.5">
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Adding customer...</span>
                </>
              ) : (
                'Add customer'
              )}
            </Button>
          </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
