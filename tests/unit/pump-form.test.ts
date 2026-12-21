import { describe, expect, it } from 'vitest';

import { mapPump } from '@/features/fleet/mappers';
import { pumpFormSchema, pumpFormValues, toPumpInput } from '@/features/fleet/pump-form';

const PUMP_ID = 'a0000000-0000-4000-8000-000000000001';

/** A saved pump with only the fields that must be there. */
const bare = mapPump(
  {
    id: PUMP_ID,
    branch_id: null,
    equipment_number: '09',
    type: 'line_pump',
    status: 'available',
    make: null,
    model: null,
    model_year: null,
    boom_length_m: null,
    horizontal_reach_ft: null,
    hourly_rate_override: null,
    min_hours_override: null,
    default_operator_id: null,
    next_inspection_due: null,
    available_again_on: null,
    notes: null,
  },
  new Map(),
  '2026-12-21',
);

describe('pump form', () => {
  it('saves a pump with empty fields back as empty, never as example numbers', () => {
    const input = toPumpInput(pumpFormValues(bare));
    expect(input).toMatchObject({ year: null, boomSize: null, horizontalReach: null, hourlyRate: null, minHours: null });
    expect(input).toMatchObject({ defaultOperatorId: null, branchId: null });
    expect(pumpFormSchema(PUMP_ID).safeParse(pumpFormValues(bare)).success).toBe(true);
  });

  it('starts a new pump empty, with the only branch picked', () => {
    const values = pumpFormValues(null, 'branch-1');
    expect(values).toMatchObject({ boomSize: '', hourlyRate: '', minHours: '', year: '', branchId: 'branch-1' });
  });

  it('keeps a saved rate of 0', () => {
    expect(toPumpInput(pumpFormValues({ ...bare, hourlyRate: 0 })).hourlyRate).toBe(0);
  });

  it('shows each problem on its own field', () => {
    const check = pumpFormSchema(null).safeParse({ ...pumpFormValues(null), unitNumber: '1', make: 'Reed', hourlyRate: '9000' });
    expect(check.error?.issues.map((i) => i.path[0])).toContain('hourlyRate');
    const noBoom = pumpFormSchema(null).safeParse({ ...pumpFormValues(null), unitNumber: '1', make: 'Reed' });
    expect(noBoom.error?.issues.map((i) => i.path[0])).toEqual(['boomSize']);
  });

  it('drops the boom size of a line pump', () => {
    expect(toPumpInput({ ...pumpFormValues(bare), boomSize: '38' }).boomSize).toBeNull();
  });
});
