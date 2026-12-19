'use client';

import { useEffect } from 'react';
import { ContactRound, Loader2 } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { addEmergencyContact, updateEmergencyContact } from '@/features/fleet/server/actions';
import {
  emergencyContactFormSchema,
  type EmergencyContactFormOutput,
  type EmergencyContactFormValues,
} from '@/features/fleet/schemas';
import type { OperatorEmergencyContact } from '@/features/fleet/types';
import { reportAction } from '@/lib/action-feedback';
import { useHoldLiveUpdates } from '@/components/providers/live-updates';
import { cn } from '@/lib/utils';

interface EmergencyContactDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  operatorId: string;
  operatorName: string;
  /** The contact being edited, or null to add a new one. */
  contact: OperatorEmergencyContact | null;
  onSaved: () => void;
}

/** One tap fills the relationship; anything else can still be typed. */
const RELATIONSHIPS = ['Spouse', 'Partner', 'Parent', 'Sibling', 'Friend'] as const;

const valuesOf = (contact: OperatorEmergencyContact | null): EmergencyContactFormValues => ({
  name: contact?.name ?? '',
  relationship: contact?.relationship ?? '',
  phone: contact?.phone ?? '',
});

/** Adds or edits one of an operator's emergency contacts. */
export function EmergencyContactDialog({
  open,
  onOpenChange,
  operatorId,
  operatorName,
  contact,
  onSaved,
}: EmergencyContactDialogProps) {
  useHoldLiveUpdates(open);
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EmergencyContactFormValues, unknown, EmergencyContactFormOutput>({
    resolver: zodResolver(emergencyContactFormSchema),
    defaultValues: valuesOf(null),
  });

  useEffect(() => {
    if (open) reset(valuesOf(contact));
  }, [open, contact, reset]);

  const relationship = (useWatch({ control, name: 'relationship' }) ?? '').trim().toLowerCase();

  // The form is checked here; the server checks the same typed values again.
  const onSubmit = async () => {
    const values = getValues();
    const result = contact
      ? await updateEmergencyContact({ ...values, id: contact.id })
      : await addEmergencyContact({ ...values, employeeId: operatorId });
    if (!result.ok && result.fieldErrors?.name?.[0]) {
      setError('name', { message: result.fieldErrors.name[0] });
      return;
    }
    if (!reportAction(result, { entity: 'emergency contact' })) return;
    toast.success(contact ? 'Emergency contact updated' : 'Emergency contact added', {
      description: values.name.trim(),
    });
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent
        fullScreenOnMobile
        className="sm:max-w-[460px] p-0 gap-0 rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
      >
        <DialogHeader className="px-6 pt-6 pb-5 flex-row items-start gap-3.5 text-left">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand ring-1 ring-inset ring-brand/20">
            <ContactRound className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1 pr-8">
            <DialogTitle className="text-base font-bold text-slate-900 tracking-tight">
              {contact ? 'Edit emergency contact' : 'Add emergency contact'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Operator: <span className="font-semibold text-slate-700">{operatorName}</span>
            </DialogDescription>
          </div>
        </DialogHeader>

        <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
          <fieldset disabled={isSubmitting} className="px-6 pb-6 space-y-4 min-w-0 border-0 m-0">
            <FormField id="emergency-name" label="Full name" error={errors.name?.message}>
              <Input
                id="emergency-name"
                autoFocus
                placeholder="e.g. Sarah Fonseca"
                autoComplete="off"
                className="h-11 text-sm"
                aria-invalid={Boolean(errors.name)}
                aria-describedby="emergency-name-message"
                {...register('name')}
              />
            </FormField>

            <Controller
              control={control}
              name="phone"
              render={({ field }) => (
                <FormField id="emergency-phone" label="Phone" error={errors.phone?.message}>
                  <PhoneInput
                    id="emergency-phone"
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    error={errors.phone?.message}
                    aria-describedby="emergency-phone-message"
                    className="h-11 text-sm"
                  />
                </FormField>
              )}
            />

            <FormField
              id="emergency-relationship"
              label="Relationship"
              error={errors.relationship?.message}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common relationships">
                  {RELATIONSHIPS.map((option) => {
                    const active = relationship === option.toLowerCase();
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setValue('relationship', active ? '' : option, { shouldDirty: true, shouldValidate: true })
                        }
                        className={cn(
                          'h-8 px-3 rounded-full border text-xs font-semibold transition-colors cursor-pointer',
                          active
                            ? 'border-brand bg-brand-light text-brand'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
                        )}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
                <Input
                  id="emergency-relationship"
                  placeholder="Or type it, e.g. Uncle"
                  autoComplete="off"
                  className="h-11 text-sm"
                  aria-invalid={Boolean(errors.relationship)}
                  aria-describedby="emergency-relationship-message"
                  {...register('relationship')}
                />
              </div>
            </FormField>
          </fieldset>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 px-6 py-4 border-t border-slate-100 bg-slate-50/70">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="h-10 px-5 text-sm font-semibold bg-white"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="brand"
              disabled={isSubmitting}
              className="h-10 px-6 text-sm font-semibold gap-1.5"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {contact ? 'Save changes' : 'Add contact'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
