'use client';

import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Hourglass, Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';
import { formatE164 } from '@/lib/phone';
import { reportAction } from '@/lib/action-feedback';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { PhoneInput } from '@/components/ui/phone-input';
import { Switch } from '@/components/ui/switch';
import { setInspectionAlert } from '@/features/notifications/server/actions';
import { setInspectionAlertSchema, type SetInspectionAlertInput } from '@/features/notifications/schemas';
import type { InspectionAlertSetting } from '@/features/notifications/server/queries';

interface InspectionAlertCardProps {
  setting: InspectionAlertSetting;
  /** Owners and admins only. */
  canEdit: boolean;
}

/** Texts dispatch when a customer taps "Waiting on inspection" on their confirmation link. */
export function InspectionAlertCard({ setting, canEdit }: InspectionAlertCardProps) {
  const router = useRouter();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SetInspectionAlertInput>({
    resolver: zodResolver(setInspectionAlertSchema),
    defaultValues: { enabled: setting.phone ? setting.enabled : false, phone: formatE164(setting.phone) },
  });

  const onSubmit = async (values: SetInspectionAlertInput) => {
    const result = await setInspectionAlert(values);
    if (!reportAction(result, { entity: 'setting', refresh: () => router.refresh() })) return;
    reset(values);
  };

  return (
    <form
      noValidate
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      className="rounded-xl border border-border bg-card shadow-2xs overflow-hidden"
    >
      <div className="p-4 sm:px-6 flex items-start justify-between gap-4">
        <div className="flex min-w-0 gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-100">
            <Hourglass className="h-4 w-4" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="font-semibold text-sm text-foreground">Customer is waiting on inspection</p>
            <p className="text-xs text-muted-foreground">
              Texts dispatch when a customer taps Waiting on inspection on their confirmation link.
            </p>
          </div>
        </div>
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <div className="inline-flex items-center gap-2 shrink-0">
              <Switch
                checked={field.value}
                disabled={!canEdit || isSubmitting}
                onCheckedChange={field.onChange}
                aria-label="Text dispatch when a customer is waiting on inspection"
              />
              <span className={cn('text-xs font-semibold w-7 text-left', field.value ? 'text-brand' : 'text-muted-foreground')}>
                {field.value ? 'On' : 'Off'}
              </span>
            </div>
          )}
        />
      </div>

      <div className="px-4 sm:px-6 pb-4 flex flex-col sm:flex-row sm:items-end gap-3">
        <Controller
          control={control}
          name="phone"
          render={({ field }) => (
            <FormField id="dispatch-alert-phone" label="Send the text to" error={errors.phone?.message} className="sm:w-64">
              <PhoneInput
                id="dispatch-alert-phone"
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                disabled={!canEdit || isSubmitting}
                error={errors.phone?.message}
                aria-describedby="dispatch-alert-phone-message"
              />
            </FormField>
          )}
        />
        {canEdit && (
          <Button
            type="submit"
            variant="brand"
            size="sm"
            disabled={isSubmitting || !isDirty}
            className="h-9 px-5 text-xs font-semibold gap-1.5 sm:mb-px"
          >
            {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save
          </Button>
        )}
      </div>

      {!canEdit && (
        <p className="px-4 sm:px-6 py-3 border-t border-border text-xs text-muted-foreground">
          Only an owner or admin can change this.
        </p>
      )}
    </form>
  );
}
