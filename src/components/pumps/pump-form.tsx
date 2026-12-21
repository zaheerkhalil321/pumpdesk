'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Controller, useForm, useWatch, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, UserPlus } from 'lucide-react';
import { toast } from 'sonner';

import { AddOperatorModal } from '@/components/operators/add-operator-modal';
import { AppSelect, type SelectOption } from '@/components/ui/app-select';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { pickableBranches } from '@/features/fleet/mappers';
import { pumpFormSchema, pumpFormValues, toPumpInput, type PumpFormValues } from '@/features/fleet/pump-form';
import { createPump, updatePump } from '@/features/fleet/server/actions';
import type { BranchOption, OperatorItem, PumpItem } from '@/features/fleet/types';
import { reportAction } from '@/lib/action-feedback';

const MAKES = ['Putzmeister', 'Schwing', 'Alliance', 'Reed', 'Trailer rig'];
const LINK = 'inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline cursor-pointer';

interface PumpFormProps {
  /** The pump being edited, or null to add a new one. */
  pump: PumpItem | null;
  pumps: PumpItem[];
  operators: OperatorItem[];
  branchOptions: BranchOption[];
  onSaved: () => void;
  onCancel: () => void;
  /** Opens an operator's own details from the operator picker. */
  onEditOperator?: (operator: OperatorItem) => void;
}

/** The one pump form, for a new pump and for editing a saved one. Mount it fresh each time it opens. */
export function PumpForm({ pump, pumps, operators, branchOptions, onSaved, onCancel, onEditOperator }: PumpFormProps) {
  const router = useRouter();
  const [isAddOperatorOpen, setIsAddOperatorOpen] = useState(false);
  // Active branches, plus this pump's own branch if it was switched off. A single branch comes picked for a new pump.
  const branches = pickableBranches(branchOptions, pump?.branchId ?? null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PumpFormValues>({
    resolver: zodResolver(pumpFormSchema(pump?.id ?? null)),
    defaultValues: pumpFormValues(pump, branches.length === 1 ? branches[0].value : null),
    mode: 'onTouched',
  });
  const [type, unitNumber, boomSize, status, operatorId] = useWatch({
    control,
    name: ['type', 'unitNumber', 'boomSize', 'status', 'operatorId'],
  });
  const isBoom = type === 'boom_pump';
  const unit = unitNumber.trim();
  const displayCode = isBoom && boomSize.trim() ? `${unit} · ${boomSize.trim()}M` : `${unit} · Line`;
  const operator = operators.find((o) => o.id === operatorId);

  const onSubmit = async (values: PumpFormValues) => {
    const input = toPumpInput(values);
    const result = pump ? await updatePump({ ...input, id: pump.id }) : await createPump(input);
    if (!reportAction(result, { entity: 'pump', refresh: () => router.refresh() })) return;
    if (pump) {
      toast.success('Equipment details updated', { description: `Unit ${displayCode} specifications have been saved.` });
    } else {
      toast.success('New pump added to fleet', {
        description: `${displayCode} (${`${values.make} ${values.model}`.trim()}) is ready for dispatch.`,
      });
    }
    onSaved();
  };

  const select = (name: FieldPath<PumpFormValues>, options: readonly (string | SelectOption)[], placeholder?: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <AppSelect
          id={`pump-${name}`}
          value={field.value}
          onChange={field.onChange}
          options={[...options]}
          placeholder={placeholder}
          error={Boolean(errors[name])}
        />
      )}
    />
  );
  const date = (name: 'availableAgainOn' | 'inspectionDate', ariaLabel: string, placeholder: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <DatePicker size="sm" ariaLabel={ariaLabel} value={field.value} onChange={field.onChange} placeholder={placeholder} />
      )}
    />
  );
  const number = (
    name: 'year' | 'boomSize' | 'horizontalReach' | 'hourlyRate' | 'minHours',
    label: string,
    range: string,
    placeholder: string,
    step?: number,
  ) => (
    <FormField
      id={`pump-${name}`}
      label={label}
      error={errors[name]?.message}
      labelAction={<span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-muted-foreground">{range}</span>}
    >
      <Input
        id={`pump-${name}`}
        type="number"
        step={step}
        placeholder={placeholder}
        disabled={name === 'boomSize' && !isBoom}
        aria-invalid={Boolean(errors[name]) || undefined}
        className="h-9 text-xs sm:text-xs"
        {...register(name)}
      />
    </FormField>
  );

  return (
    <>
      <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
        <div className="grid grid-cols-2 items-start gap-3">
          <FormField
            id="pump-unitNumber"
            label="Unit number *"
            error={errors.unitNumber?.message}
            labelAction={<span className="font-mono text-[10px] text-muted-foreground">{unitNumber.length}/15</span>}
          >
            <Input
              id="pump-unitNumber"
              maxLength={15}
              autoFocus={!pump}
              placeholder="e.g. 05 or P-04"
              aria-invalid={Boolean(errors.unitNumber) || undefined}
              className="h-9 text-xs sm:text-xs"
              {...register('unitNumber')}
            />
          </FormField>
          <FormField id="pump-type" label="Equipment type">
            {select('type', [
              { value: 'boom_pump', label: 'Boom pump' },
              { value: 'line_pump', label: 'Line pump' },
            ])}
          </FormField>
          <FormField id="pump-make" label={pump ? 'Manufacturer' : 'Manufacturer *'} error={errors.make?.message}>
            {pump ? (
              <Input id="pump-make" placeholder="e.g. Putzmeister" className="h-9 text-xs sm:text-xs" {...register('make')} />
            ) : (
              select('make', MAKES, 'Select manufacturer')
            )}
          </FormField>
          <FormField id="pump-model" label="Model" error={errors.model?.message}>
            <Input id="pump-model" placeholder="e.g. 38Z or B50" className="h-9 text-xs sm:text-xs" {...register('model')} />
          </FormField>
          {number('boomSize', isBoom ? 'Boom size *' : 'Boom size', '1–100 M', isBoom ? 'e.g. 38' : 'N/A')}
          {number('horizontalReach', 'Horiz. reach', '0–500 ft', isBoom ? 'e.g. 124' : 'e.g. 500')}
          {number('hourlyRate', 'Hourly rate', '$0–$5k', 'Not set', 5)}
          {number('minHours', 'Min callout', '1–24 hrs', 'Company min.', 0.5)}
          {number('year', 'Year', '1980–2030', 'Not set')}
          <FormField id="pump-branchId" label="Branch">
            {select('branchId', [{ value: 'none', label: 'No branch' }, ...branches])}
          </FormField>
        </div>

        <FormField
          id="pump-operatorId"
          label="Default operator"
          labelAction={
            <span className="flex items-center gap-3">
              {operator && onEditOperator && (
                <button type="button" onClick={() => onEditOperator(operator)} className={LINK}>
                  <Pencil className="h-3 w-3" />
                  <span>Edit operator</span>
                </button>
              )}
              <button type="button" onClick={() => setIsAddOperatorOpen(true)} className={LINK}>
                <UserPlus className="h-3 w-3" />
                <span>New operator</span>
              </button>
            </span>
          }
        >
          {select('operatorId', [
            { value: 'none', label: 'None (Unassigned)' },
            ...operators.map((o) => ({ value: o.id, label: `${o.name} (${o.role})` })),
          ])}
        </FormField>

        {pump && (
          <>
            <FormField id="pump-status" label="Equipment status">
              {select('status', [
                { value: 'available', label: 'Available (Yard ready)' },
                { value: 'maintenance', label: 'In maintenance' },
              ])}
            </FormField>
            {status === 'maintenance' && (
              <div className="space-y-3 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3">
                <FormField id="pump-maintenanceNote" label="Maintenance note" error={errors.maintenanceNote?.message}>
                  <Input
                    id="pump-maintenanceNote"
                    placeholder="e.g. Hydraulic pump service & annual boom ultrasonic check"
                    className="h-9 bg-white text-xs"
                    {...register('maintenanceNote')}
                  />
                </FormField>
                <FormField
                  id="pump-availableAgainOn"
                  label="Available again on"
                  error={errors.availableAgainOn?.message}
                  hint="With a date, the pump becomes available on that day. Without one, it stays in maintenance until you set it back to available."
                >
                  {date('availableAgainOn', 'Date the pump is available again', 'Pick a date (optional)')}
                </FormField>
              </div>
            )}
            <FormField id="pump-inspectionDate" label="Next DOT inspection date" error={errors.inspectionDate?.message}>
              {date('inspectionDate', 'Next DOT inspection date', 'Pick an inspection date')}
            </FormField>
          </>
        )}

        <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
          <span className="font-medium text-muted-foreground">Schedule display code:</span>
          <span className="font-mono font-bold text-foreground">{unit ? displayCode : '—'}</span>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-border pt-3">
          <Button type="button" variant="outline" size="sm" onClick={onCancel} className="h-9 px-3.5 text-xs font-semibold">
            Cancel
          </Button>
          <Button type="submit" variant="brand" size="sm" disabled={isSubmitting} className="h-9 px-4 text-xs font-semibold">
            {isSubmitting ? 'Saving...' : pump ? 'Save specifications' : 'Add rig'}
          </Button>
        </div>
      </form>

      {/* Outside the form, so saving a new operator does not submit the pump too. */}
      <AddOperatorModal
        open={isAddOperatorOpen}
        onOpenChange={setIsAddOperatorOpen}
        pumps={pumps}
        branchOptions={branchOptions}
        initialPumpId={pump?.id}
        onCreated={(id) => setValue('operatorId', id, { shouldDirty: true })}
      />
    </>
  );
}
