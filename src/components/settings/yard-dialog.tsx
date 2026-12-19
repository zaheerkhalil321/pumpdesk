'use client';

import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

import { AddressAutocomplete } from '@/components/ui/address-autocomplete';
import { AppSelect } from '@/components/ui/app-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { createYard, updateYard } from '@/features/yards/server/actions';
import type { Coords } from '@/features/places/coords';
import { yardFormSchema, type YardFormValues } from '@/features/yards/schemas';
import type { YardItem } from '@/features/yards/types';
import { reportAction } from '@/lib/action-feedback';

interface YardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The yard being edited, or null to add a new one. */
  yard: YardItem | null;
  /** The branch a new yard goes under (the card it was added from). */
  defaultBranchId: string | null;
  /** The branches a yard can belong to. */
  branches: readonly { id: string; name: string }[];
  onSaved: () => void;
}

/** Adds or edits a yard: a name and the address Google drives from. */
export function YardDialog({ open, onOpenChange, yard, defaultBranchId, branches, onSaved }: YardDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<YardFormValues>({
    resolver: zodResolver(yardFormSchema),
    defaultValues: { branchId: '', name: '', address: '', latitude: null, longitude: null },
  });

  /** The address's map point: set by a Google pick, cleared by any hand edit, so it always matches the text. */
  const setCoords = (coords: Coords | null) => {
    setValue('latitude', coords?.latitude ?? null, { shouldDirty: true });
    setValue('longitude', coords?.longitude ?? null, { shouldDirty: true, shouldValidate: coords != null });
  };

  useEffect(() => {
    if (open) {
      reset({
        branchId: yard?.branchId ?? defaultBranchId ?? '',
        name: yard?.name ?? '',
        address: yard?.address ?? '',
        latitude: yard?.latitude ?? null,
        longitude: yard?.longitude ?? null,
      });
    }
  }, [open, yard, defaultBranchId, reset]);

  const onSubmit = async (values: YardFormValues) => {
    const result = yard
      ? await updateYard({ ...values, id: yard.id, isActive: yard.isActive })
      : await createYard(values);
    if (!reportAction(result, { entity: 'yard' })) return;
    toast.success(yard ? 'Yard updated' : 'Yard added', { description: values.name.trim() });
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent fullScreenOnMobile className="sm:max-w-[440px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">
            {yard ? 'Edit yard' : 'New yard'}
          </DialogTitle>
          <p className="text-xs text-slate-500">
            Where an operator starts the day, such as the shop or their home. Drive time to a job starts here.
          </p>
        </DialogHeader>

        <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-3.5">
          <fieldset disabled={isSubmitting} className="space-y-3.5 min-w-0 border-0 p-0 m-0">
            <FormField id="yard-name" label="Name" error={errors.name?.message}>
              <Input id="yard-name" autoFocus placeholder="Yard #1" className="h-10 text-sm" {...register('name')} />
            </FormField>
            <FormField id="yard-branch" label="Branch" error={errors.branchId?.message}>
              <Controller
                control={control}
                name="branchId"
                render={({ field }) => (
                  <AppSelect
                    id="yard-branch"
                    value={field.value}
                    onChange={field.onChange}
                    options={branches.map((b) => ({ value: b.id, label: b.name }))}
                    placeholder="Pick a branch"
                    error={Boolean(errors.branchId)}
                    className="h-10 w-full text-sm"
                  />
                )}
              />
            </FormField>
            <FormField id="yard-address" label="Address" error={errors.address?.message}>
              <Controller
                control={control}
                name="address"
                render={({ field }) => (
                  <AddressAutocomplete
                    id="yard-address"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    onPick={(text) => field.onChange(text)}
                    onCoordsChange={setCoords}
                    placeholder="Start typing, e.g. 54 Montgomery Ave, Warren"
                    error={Boolean(errors.address)}
                    className="h-10 text-sm"
                  />
                )}
              />
            </FormField>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 px-4 text-xs font-semibold"
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="brand" size="sm" disabled={isSubmitting} className="h-9 px-5 text-xs font-semibold gap-1.5">
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : yard ? (
                  'Save yard'
                ) : (
                  'Add yard'
                )}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
