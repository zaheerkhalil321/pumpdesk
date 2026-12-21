import { z } from 'zod';

import { createPumpSchema, updatePumpSchema } from '@/features/fleet/schemas';
import type { PumpItem } from '@/features/fleet/types';

/** What the pump form holds: text as typed, and "none" for a picker with nothing chosen. */
const values = z.object({
  unitNumber: z.string(),
  make: z.string(),
  model: z.string(),
  year: z.string(),
  type: z.enum(['boom_pump', 'line_pump']),
  boomSize: z.string(),
  horizontalReach: z.string(),
  hourlyRate: z.string(),
  minHours: z.string(),
  operatorId: z.string(),
  branchId: z.string(),
  status: z.enum(['available', 'maintenance']),
  maintenanceNote: z.string(),
  availableAgainOn: z.string(),
  inspectionDate: z.string(),
});
export type PumpFormValues = z.infer<typeof values>;

/**
 * The form's starting values. A field the pump has no value for stays empty: filling in an example number
 * would save it as real, and a made-up minimum changes the hours a ticket is billed for.
 */
export function pumpFormValues(pump: PumpItem | null, defaultBranchId: string | null = null): PumpFormValues {
  const operatorId = pump?.defaultOperator.id;
  return {
    unitNumber: pump?.unitNumber ?? '',
    make: pump?.make ?? '',
    model: pump?.model ?? '',
    year: pump?.year ?? '',
    type: pump?.type ?? 'boom_pump',
    boomSize: String(pump?.boomSize ?? ''),
    horizontalReach: String(pump?.horizontalReach ?? ''),
    hourlyRate: String(pump?.hourlyRate ?? ''),
    minHours: String(pump?.minHours ?? ''),
    operatorId: operatorId && operatorId !== 'unassigned' ? operatorId : 'none',
    branchId: (pump ? pump.branchId : defaultBranchId) ?? 'none',
    status: pump?.status ?? 'available',
    maintenanceNote: pump?.maintenanceNote ?? '',
    availableAgainOn: pump?.availableAgainOn ?? '',
    inspectionDate: pump?.nextInspection.iso ?? '',
  };
}

const numberOrNull = (text: string) => (text.trim() === '' ? null : Number(text));
const idOrNull = (id: string) => (id === 'none' ? null : id);

/** The form's values as the server takes them. */
export function toPumpInput({ operatorId, branchId, ...form }: PumpFormValues) {
  return {
    ...form,
    year: numberOrNull(form.year),
    boomSize: form.type === 'boom_pump' ? numberOrNull(form.boomSize) : null,
    horizontalReach: numberOrNull(form.horizontalReach),
    hourlyRate: numberOrNull(form.hourlyRate),
    minHours: numberOrNull(form.minHours),
    defaultOperatorId: idOrNull(operatorId),
    branchId: idOrNull(branchId),
  };
}

/** Checks the form with the server's own rules, so the limits are written down once. */
export function pumpFormSchema(pumpId: string | null) {
  return values.superRefine((form, ctx) => {
    const input = toPumpInput(form);
    const check = pumpId ? updatePumpSchema.safeParse({ ...input, id: pumpId }) : createPumpSchema.safeParse(input);
    for (const issue of check.error?.issues ?? []) {
      ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message });
    }
  });
}
