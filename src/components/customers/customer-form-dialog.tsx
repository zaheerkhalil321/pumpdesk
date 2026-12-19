'use client';
/* eslint-disable react-hooks/incompatible-library */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PhoneInput, phoneProblem } from '@/components/ui/phone-input';
import { StatusSwitch } from '@/components/ui/status-switch';
import { CustomerSignatureSwitch } from '@/components/customers/customer-signature-switch';
import { CustomerAddressFields, type AddressValue } from '@/components/customers/customer-address-fields';
import { DuplicateCustomerAlert } from '@/components/customers/duplicate-customer-alert';
import { EmailListField } from '@/components/customers/email-list-field';
import { createCustomer, updateCustomer } from '@/features/crm/server/actions';
import { findSameNameCustomer } from '@/features/crm/duplicates';
import { addressProblems, repeatedEmails } from '@/features/crm/form-checks';
import type { CustomerDetail } from '@/features/crm/types';
import { reportAction } from '@/lib/action-feedback';
import { useHoldLiveUpdates } from '@/components/providers/live-updates';
import { cn } from '@/lib/utils';

const validEmail = (value: string) => value.trim() === '' || z.email().safeParse(value.trim()).success;

const formSchema = z.object({
  businessName: z.string().trim().min(1, 'Company name is required').max(120, 'Keep this under 120 characters'),
  contactName: z.string().trim().max(120, 'Keep this under 120 characters'),
  phone: z.string(),
  active: z.boolean(),
  emails: z.array(z.string().refine(validEmail, 'Enter a valid email address')),
  address: z.object({
    line1: z.string(),
    city: z.string(),
    state: z.string(),
    postalCode: z.string(),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
  }),
  billingSameAsAddress: z.boolean(),
  requireSignature: z.boolean(),
  billing: z.object({ line1: z.string(), city: z.string(), state: z.string(), postalCode: z.string() }),
}).superRefine((v, ctx) => {
  for (const i of repeatedEmails(v.emails)) {
    ctx.addIssue({ code: 'custom', path: ['emails', i], message: 'This email is already listed' });
  }
  const checks: ['address' | 'billing', AddressValue][] = [['address', v.address]];
  if (!v.billingSameAsAddress) checks.push(['billing', v.billing]);
  for (const [key, value] of checks) {
    for (const [field, message] of Object.entries(addressProblems(value))) {
      ctx.addIssue({ code: 'custom', path: [key, field], message });
    }
  }
});
type FormValues = z.infer<typeof formSchema>;

const EMPTY_ADDRESS: AddressValue = { line1: '', city: '', state: '', postalCode: '' };

function startValues(customer?: CustomerDetail): FormValues {
  if (!customer) {
    return {
      businessName: '',
      contactName: '',
      phone: '',
      active: true,
      emails: [''],
      address: EMPTY_ADDRESS,
      billingSameAsAddress: true,
      requireSignature: false,
      billing: EMPTY_ADDRESS,
    };
  }
  return {
    businessName: customer.name,
    contactName: '',
    phone: customer.phone,
    active: customer.status === 'Active',
    emails: [customer.email, ...customer.extraEmails].filter((e, i) => i === 0 || e),
    address: {
      line1: customer.addressLine1,
      city: customer.city,
      state: customer.state,
      postalCode: customer.postalCode,
      latitude: customer.latitude,
      longitude: customer.longitude,
    },
    billingSameAsAddress: customer.billingSameAsAddress,
    requireSignature: customer.requireSignature,
    billing: {
      line1: customer.billingAddressLine1,
      city: customer.billingCity,
      state: customer.billingState,
      postalCode: customer.billingPostalCode,
    },
  };
}

interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Editing a saved customer; leave out to add a new one. */
  customer?: CustomerDetail;
  /** Customers already on file, to warn when the new name is already used. */
  existingCustomers?: readonly { id: string; name: string }[];
}

/** Add new customer and Edit customer: company, contact, emails, address and billing address. */
export function CustomerFormDialog({ open, onOpenChange, customer, existingCustomers = [] }: CustomerFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        fullScreenOnMobile
        className="sm:max-w-[480px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl space-y-4 sm:max-h-[92vh] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">
            {customer ? 'Edit customer' : 'Add new customer'}
          </DialogTitle>
        </DialogHeader>
        {/* A fresh form each time it opens. */}
        {open && (
          <CustomerForm customer={customer} existingCustomers={existingCustomers} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CustomerForm({
  customer,
  existingCustomers,
  onDone,
}: {
  customer?: CustomerDetail;
  existingCustomers: readonly { id: string; name: string }[];
  onDone: () => void;
}) {
  // A live update would pair the typed values with a newer version and save over someone else's change.
  useHoldLiveUpdates();
  const router = useRouter();
  const [isSaving, startSaving] = useTransition();
  // Set once the dispatcher has seen the "name already used" warning and chosen to go ahead.
  const [sameNameOk, setSameNameOk] = useState(false);
  const [sameName, setSameName] = useState<{ id: string; name: string } | null>(null);
  // True when the alert came from pressing Add customer, so "Create a new one" saves straight away.
  const [sameNameOnSave, setSameNameOnSave] = useState(false);

  /** Warns as soon as the name box is left, before the rest of the form is filled in. */
  // On edit, only a rename to another customer's name is flagged; keeping the same name is fine.
  const renamedToOther = (name: string) =>
    customer && name.trim().toLowerCase() === customer.name.trim().toLowerCase()
      ? null
      : findSameNameCustomer(name, existingCustomers, customer?.id);

  const checkSameName = (name: string) => {
    if (sameNameOk) return;
    setSameNameOnSave(false);
    setSameName(renamedToOther(name));
  };

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: startValues(customer) });

  const save = (values: FormValues, allowSameName: boolean) => {
    const phoneError = phoneProblem(values.phone);
    if (phoneError) {
      toast.error(phoneError);
      return;
    }
    if (!allowSameName) {
      const existing = renamedToOther(values.businessName);
      if (existing) {
        setSameNameOnSave(true);
        setSameName(existing);
        return;
      }
    }

    const emails = values.emails.map((e) => e.trim()).filter(Boolean);
    const shared = {
      businessName: values.businessName,
      phone: values.phone,
      email: emails[0] ?? '',
      extraEmails: emails.slice(1),
      addressLine1: values.address.line1,
      city: values.address.city,
      state: values.address.state,
      postalCode: values.address.postalCode,
      latitude: values.address.latitude ?? null,
      longitude: values.address.longitude ?? null,
      billingSameAsAddress: values.billingSameAsAddress,
      billingAddressLine1: values.billing.line1,
      billingCity: values.billing.city,
      billingState: values.billing.state,
      billingPostalCode: values.billing.postalCode,
      status: values.active ? ('active' as const) : ('inactive' as const),
      requireSignature: values.requireSignature,
    };

    startSaving(async () => {
      if (customer) {
        const result = await updateCustomer({ ...shared, id: customer.id, version: customer.version });
        if (!reportAction(result, { entity: 'customer', refresh: () => router.refresh() })) return;
        toast.success('Customer saved', { description: values.businessName.trim() });
        onDone();
        return;
      }
      const result = await createCustomer({ ...shared, contactName: values.contactName });
      if (!reportAction(result, { entity: 'customer', refresh: () => router.refresh() })) return;
      toast.success('Customer added', { description: values.businessName.trim() });
      if (!result.data.contactSaved) {
        toast.warning('The lead contact could not be saved. Add it from the customer page.');
      }
      onDone();
    });
  };

  const emailErrors = (errors.emails ?? []) as ({ message?: string } | undefined)[];
  const inputClass =
    'h-10 text-sm font-medium text-slate-900 border-slate-200 bg-white placeholder:text-slate-400 focus-visible:border-brand rounded-lg shadow-2xs';

  return (
    <form onSubmit={handleSubmit((values) => save(values, sameNameOk))} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="customer-name" className="text-xs font-semibold text-slate-700 block">
          Company name <span className="text-red-500">*</span>
        </label>
        <Input
          id="customer-name"
          {...register('businessName', {
            onChange: () => {
              setSameName(null);
              setSameNameOk(false);
            },
            onBlur: (e) => checkSameName(e.target.value),
          })}
          placeholder="e.g. Acme Concrete Contractors"
          aria-invalid={Boolean(errors.businessName)}
          className={cn(inputClass, errors.businessName && 'border-red-500 bg-red-50/20')}
        />
        {errors.businessName && <p className="text-[11px] text-red-500 font-medium">{errors.businessName.message}</p>}
      </div>

      {sameName && (
        <DuplicateCustomerAlert
          existing={sameName}
          isRename={Boolean(customer)}
          disabled={isSaving}
          onCreateAnyway={() => {
            setSameNameOk(true);
            setSameName(null);
            if (sameNameOnSave) void handleSubmit((values) => save(values, true))();
          }}
        />
      )}

      {!customer && (
        <div className="space-y-1.5">
          <label htmlFor="customer-contact" className="text-xs font-semibold text-slate-700 block">
            Lead contact person
          </label>
          <Input id="customer-contact" {...register('contactName')} placeholder="e.g. John Doe" className={inputClass} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="customer-phone" className="text-xs font-semibold text-slate-700 block">
            Phone number
          </label>
          <PhoneInput
            id="customer-phone"
            value={watch('phone')}
            onValueChange={(value) => setValue('phone', value)}
            placeholder="(207) 555-0188"
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-slate-700 block">Status</span>
          <StatusSwitch
            compact
            ariaLabel="Customer is active"
            checked={watch('active')}
            onCheckedChange={(on) => setValue('active', on)}
            className="h-10"
          />
        </div>
      </div>

      <EmailListField
        emails={watch('emails')}
        onChange={(emails) => setValue('emails', emails, { shouldValidate: Boolean(errors.emails) })}
        errors={emailErrors.map((e) => e?.message)}
      />

      <div className="space-y-2">
        <span className="text-xs font-bold text-slate-900 block">Address</span>
        <CustomerAddressFields
          idPrefix="customer-address"
          value={watch('address')}
          onChange={(value) => setValue('address', value, { shouldValidate: Boolean(errors.address) })}
          errors={{ state: errors.address?.state?.message, postalCode: errors.address?.postalCode?.message }}
        />
      </div>

      <div className="space-y-3">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <Checkbox
            checked={watch('billingSameAsAddress')}
            onCheckedChange={(checked) => setValue('billingSameAsAddress', checked)}
            aria-label="Billing address same as address"
          />
          <span className="text-xs font-semibold text-slate-700">Billing address is the same as the address</span>
        </label>
        {!watch('billingSameAsAddress') && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <span className="text-xs font-bold text-slate-900 block">Billing address</span>
            <CustomerAddressFields
              idPrefix="customer-billing"
              value={watch('billing')}
              onChange={(value) => setValue('billing', value, { shouldValidate: Boolean(errors.billing) })}
              errors={{ state: errors.billing?.state?.message, postalCode: errors.billing?.postalCode?.message }}
            />
          </div>
        )}
      </div>

      <CustomerSignatureSwitch
        checked={watch('requireSignature')}
        onCheckedChange={(on) => setValue('requireSignature', on)}
      />

      <div className="pt-2 flex items-center justify-end gap-2.5">
        <Button
          type="button"
          variant="outline"
          onClick={onDone}
          className="h-9 px-4 text-sm font-medium border-slate-200 text-slate-700 rounded-lg cursor-pointer"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSaving}
          className="h-9 px-4 text-sm font-semibold bg-brand hover:bg-brand-hover text-white rounded-lg cursor-pointer"
        >
          {isSaving ? 'Saving...' : customer ? 'Save changes' : 'Add customer'}
        </Button>
      </div>
    </form>
  );
}
