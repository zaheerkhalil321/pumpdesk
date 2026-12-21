'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { z } from 'zod';
import { toast } from 'sonner';

import { AddressAutocomplete } from '@/components/ui/address-autocomplete';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { createJobSite, deleteJobSite, updateJobSite } from '@/features/crm/server/actions';
import type { JobSiteItem } from '@/features/crm/types';
import { formatAddress } from '@/features/crm/mappers';
import { parseUsAddress } from '@/features/orders/address';
import type { Coords } from '@/features/places/coords';
import { reportAction } from '@/lib/action-feedback';

const formSchema = z.object({
  name: z.string().trim().max(120, 'Keep this under 120 characters'),
  addressLine1: z.string().trim().max(160, 'Keep this under 160 characters'),
  city: z.string().trim().min(1, 'Town is required').max(80, 'Keep this under 80 characters'),
  state: z.string().trim().min(1, 'State is required').toUpperCase(),
  postalCode: z.string().trim().max(12, 'Keep this under 12 characters'),
});
type FormValues = z.infer<typeof formSchema>;

interface JobSiteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  customerName: string;
  /** The site being edited; leave out to add a new one. */
  site?: JobSiteItem;
  /** Called with the new site, e.g. so an order form can pick it. */
  onCreated?: (site: { id: string; label: string; address: string }) => void;
}

/** Adds a job site to a customer, or edits a saved one, without leaving the page. Only the town is required. */
export function JobSiteDialog({ open, onOpenChange, ...form }: JobSiteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent fullScreenOnMobile className="sm:max-w-[430px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl space-y-4">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">
            {form.site ? 'Edit job site' : `Add job site for ${form.customerName}`}
          </DialogTitle>
        </DialogHeader>
        <JobSiteForm {...form} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

type JobSiteFormProps = Omit<JobSiteDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void };

function JobSiteForm({ customerId, customerName, site, onCreated, onDone }: JobSiteFormProps) {
  const router = useRouter();
  const refresh = () => router.refresh();
  const [isDeleting, startDeleting] = useTransition();
  /** The street's map point from a Google pick; null when typed or unchanged (the server keeps the old one then). */
  const [coords, setCoords] = useState<Coords | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      // A site saved without a name shows its street as the name.
      name: site && site.name !== site.addressLine1 ? site.name : '',
      addressLine1: site?.addressLine1 ?? '',
      city: site?.city ?? '',
      state: site?.state ?? 'ME',
      postalCode: site?.postalCode ?? '',
    },
  });
  const isBusy = isSubmitting || isDeleting;

  /** A Google pick fills the street, town, state and ZIP (a typed ZIP stays when Google leaves it out). */
  const fillFromGoogle = (text: string) => {
    const parsed = parseUsAddress(text);
    const fill = (field: keyof FormValues, value: string) => setValue(field, value, { shouldDirty: true, shouldValidate: true });
    if (!parsed) {
      fill('addressLine1', text);
      return;
    }
    if (parsed.addressLine1) fill('addressLine1', parsed.addressLine1);
    fill('city', parsed.city);
    fill('state', parsed.state);
    if (parsed.postalCode) fill('postalCode', parsed.postalCode);
  };

  const onSubmit = async (values: FormValues) => {
    const input = {
      ...values,
      timezone: '',
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
    };
    if (site) {
      const result = await updateJobSite({ ...input, id: site.id });
      if (!reportAction(result, { entity: 'job site', refresh })) return;
      toast.success('Job site updated');
      onDone();
      return;
    }
    const result = await createJobSite({ ...input, customerId });
    if (!reportAction(result, { entity: 'job site', refresh })) return;
    const address = formatAddress({
      line1: values.addressLine1,
      city: values.city,
      state: values.state,
      postalCode: values.postalCode,
    });
    onCreated?.({ id: result.data.id, label: values.name ? `${values.name} · ${address}` : address, address });
    toast.success('Job site added', { description: `${values.name || address} added for ${customerName}.` });
    onDone();
  };

  const handleDelete = (id: string) =>
    startDeleting(async () => {
      const result = await deleteJobSite({ id });
      if (!reportAction(result, { entity: 'job site', refresh })) return;
      toast.success('Job site deleted');
      onDone();
    });

  const input = (field: keyof FormValues) => ({
    id: `site-${field}`,
    'aria-invalid': Boolean(errors[field]) || undefined,
    className: 'h-10 text-xs sm:text-sm',
    ...register(field),
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        // On the order page this dialog sits inside the order form, so keep the submit from reaching it.
        e.stopPropagation();
        void handleSubmit(onSubmit)(e);
      }}
      className="space-y-4"
    >
      <FormField id="site-name" label="Site name (optional)" error={errors.name?.message}>
        <Input placeholder="e.g. Rockland Medical Plaza" {...input('name')} />
      </FormField>

      <FormField id="site-addressLine1" label="Address or cross streets (optional)" error={errors.addressLine1?.message}>
        <Controller
          control={control}
          name="addressLine1"
          render={({ field }) => (
            <AddressAutocomplete
              id="site-addressLine1"
              value={field.value}
              onChange={field.onChange}
              onPick={fillFromGoogle}
              onCoordsChange={setCoords}
              placeholder="Start typing, e.g. 24 Main St, Rockland"
              error={Boolean(errors.addressLine1)}
              className="h-10 text-xs sm:text-sm"
            />
          )}
        />
      </FormField>

      <div className="grid grid-cols-3 items-start gap-3">
        <FormField id="site-city" label="Town *" error={errors.city?.message} className="col-span-2">
          <Input placeholder="e.g. Rockland" {...input('city')} />
        </FormField>
        <FormField id="site-state" label="State *" error={errors.state?.message}>
          <Input maxLength={2} {...input('state')} className="h-10 text-xs uppercase sm:text-sm" />
        </FormField>
      </div>

      <FormField id="site-postalCode" label="ZIP code (optional)" error={errors.postalCode?.message}>
        <Input maxLength={10} placeholder="e.g. 04841" {...input('postalCode')} />
      </FormField>

      <div className="flex items-center justify-end gap-2.5 pt-3">
        {site && (
          <Button
            type="button"
            variant="outline"
            onClick={() => handleDelete(site.id)}
            disabled={isBusy}
            className="mr-auto h-9 gap-1.5 px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete site</span>
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onDone} className="h-9 px-4 text-xs font-semibold">
          Cancel
        </Button>
        <Button type="submit" variant="brand" disabled={isBusy} className="h-9 px-4.5 text-xs font-semibold">
          {isSubmitting ? 'Saving...' : site ? 'Save site' : 'Add job site'}
        </Button>
      </div>
    </form>
  );
}
