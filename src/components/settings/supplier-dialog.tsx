'use client';

import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

import { ListDialogFooter } from '@/components/settings/list-dialog-footer';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { StatusSwitch } from '@/components/ui/status-switch';
import { createSupplier, updateSupplier } from '@/features/suppliers/server/actions';
import { supplierFormSchema, type SupplierFormOutput, type SupplierFormValues } from '@/features/suppliers/schemas';
import type { SupplierItem } from '@/features/suppliers/types';
import { reportAction } from '@/lib/action-feedback';

const NEW_SUPPLIER: SupplierFormValues = { name: '', phone: '', email: '', isActive: true };
const FIELDS = ['name', 'phone', 'email'] as const;

interface SupplierDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The supplier being edited, or null to add a new one. */
  supplier: SupplierItem | null;
  onSaved: () => void;
  /** Orders that use this item; 0 lets an owner or admin delete it. */
  uses?: number;
  /** Owners and admins only. */
  canDelete?: boolean;
}

/** Add or edit one concrete supplier. The fields are checked with the same zod rules the server uses. */
export function SupplierDialog({ open, onOpenChange, supplier, onSaved, uses = 0, canDelete = false }: SupplierDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    control,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SupplierFormValues, unknown, SupplierFormOutput>({
    resolver: zodResolver(supplierFormSchema),
    defaultValues: NEW_SUPPLIER,
    mode: 'onTouched',
  });

  useEffect(() => {
    if (open)
      reset(
        supplier
          ? { name: supplier.name, phone: supplier.phone, email: supplier.email, isActive: supplier.isActive }
          : NEW_SUPPLIER,
      );
  }, [open, supplier, reset]);

  const save = async () => {
    // The server runs the same schema again, so it gets the values as typed.
    const { name, phone, email, isActive } = getValues();
    const result = supplier
      ? await updateSupplier({ id: supplier.id, name, phone, email, isActive })
      : await createSupplier({ name, phone, email });
    if (!result.ok) {
      const fieldErrors = result.fieldErrors ?? {};
      const field = FIELDS.find((f) => fieldErrors[f]?.[0]);
      if (field) setError(field, { message: fieldErrors[field]?.[0] });
      else reportAction(result, { entity: 'supplier' });
      return;
    }
    toast.success(supplier ? `Updated ${name.trim()}` : `Supplier added: ${name.trim()}`);
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent fullScreenOnMobile className="sm:max-w-[440px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">
            {supplier ? 'Edit concrete supplier' : 'Add concrete supplier'}
          </DialogTitle>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit(save)} className="space-y-3.5">
          <fieldset disabled={isSubmitting} className="space-y-3.5 min-w-0 border-0 p-0 m-0">
            <FormField id="supplier-name" label="Supplier name" error={errors.name?.message}>
              <Input
                id="supplier-name"
                autoFocus
                placeholder="e.g. Rockland Ready Mix"
                aria-invalid={Boolean(errors.name) || undefined}
                aria-describedby="supplier-name-message"
                className="h-10 text-sm"
                {...register('name')}
              />
            </FormField>

            <FormField id="supplier-phone" label="Dispatch phone (optional)" error={errors.phone?.message}>
              <Controller
                control={control}
                name="phone"
                render={({ field }) => (
                  <PhoneInput
                    id="supplier-phone"
                    placeholder="(207) 555-0199"
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    error={errors.phone?.message}
                    aria-describedby="supplier-phone-message"
                    className="h-10 text-sm"
                  />
                )}
              />
            </FormField>

            <FormField id="supplier-email" label="Email (optional)" error={errors.email?.message}>
              <Input
                id="supplier-email"
                type="email"
                inputMode="email"
                autoComplete="off"
                placeholder="orders@readymix.com"
                aria-invalid={Boolean(errors.email) || undefined}
                aria-describedby="supplier-email-message"
                className="h-10 text-sm"
                {...register('email')}
              />
            </FormField>

            {supplier && (
              <Controller
                control={control}
                name="isActive"
                render={({ field }) => (
                  <StatusSwitch
                    title="Supplier status"
                    ariaLabel="Supplier is active"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    description={(on) =>
                      on ? 'Active: offered when booking an order.' : 'Inactive: kept on file, not offered for new orders.'
                    }
                  />
                )}
              />
            )}
          </fieldset>

          <ListDialogFooter
            kind="supplier"
            label="supplier"
            item={supplier}
            uses={uses}
            canDelete={canDelete}
            disabled={isSubmitting}
            onDeleted={() => {
              onSaved();
              onOpenChange(false);
            }}
          >
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              {supplier ? 'Save changes' : 'Add supplier'}
            </Button>
          </ListDialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
