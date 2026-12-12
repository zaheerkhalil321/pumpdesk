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
import { StatusSwitch } from '@/components/ui/status-switch';
import { createPourType, updatePourType } from '@/features/pour-types/server/actions';
import { pourTypeFormSchema, type PourTypeFormValues } from '@/features/pour-types/schemas';
import type { PourType } from '@/features/pour-types/types';
import { reportAction } from '@/lib/action-feedback';

const NEW_POUR_TYPE: PourTypeFormValues = { name: '', isActive: true };

interface PourTypeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The pour type being edited, or null to add a new one. */
  pourType: PourType | null;
  onSaved: () => void;
  /** Orders that use this item; 0 lets an owner or admin delete it. */
  uses?: number;
  /** Owners and admins only. */
  canDelete?: boolean;
}

/** Add or edit one pour type: its name, and whether new orders can book it. */
export function PourTypeDialog({ open, onOpenChange, pourType, onSaved, uses = 0, canDelete = false }: PourTypeDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PourTypeFormValues>({ resolver: zodResolver(pourTypeFormSchema), defaultValues: NEW_POUR_TYPE });

  useEffect(() => {
    if (open) reset(pourType ? { name: pourType.name, isActive: pourType.isActive } : NEW_POUR_TYPE);
  }, [open, pourType, reset]);

  const save = async (values: PourTypeFormValues) => {
    const result = pourType ? await updatePourType({ id: pourType.id, ...values }) : await createPourType(values);
    if (!result.ok) {
      if (result.fieldErrors?.name?.[0]) setError('name', { message: result.fieldErrors.name[0] });
      else reportAction(result, { entity: 'pour type' });
      return;
    }
    toast.success(pourType ? `Updated ${values.name}` : `Pour type added: ${values.name}`);
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent fullScreenOnMobile className="sm:max-w-[420px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">
            {pourType ? 'Edit pour type' : 'Add pour type'}
          </DialogTitle>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit(save)} className="space-y-3.5">
          <fieldset disabled={isSubmitting} className="space-y-3.5 min-w-0 border-0 p-0 m-0">
            <FormField id="pour-type-name" label="Pour type name" error={errors.name?.message}>
              <Input id="pour-type-name" autoFocus placeholder="e.g. Grade beam" className="h-10 text-sm" {...register('name')} />
            </FormField>

            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <StatusSwitch
                  title="Pour type status"
                  ariaLabel="Pour type is active"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  description={(on) =>
                    on
                      ? 'Active: offered when booking an order.'
                      : 'Inactive: shown greyed out on new orders and cannot be picked. Past orders keep it.'
                  }
                />
              )}
            />
          </fieldset>

          <ListDialogFooter
            kind="pour_type"
            label="pour type"
            item={pourType}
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
              {pourType ? 'Save changes' : 'Add pour type'}
            </Button>
          </ListDialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
