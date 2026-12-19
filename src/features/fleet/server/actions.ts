'use server';

import { revalidatePath } from 'next/cache';

import type { SupabaseClient } from '@supabase/supabase-js';
import { authedAction } from '@/server/action';
import type { Database } from '@/types/database.types';
import { FieldConflictError, NotFoundError } from '@/server/errors';
import {
  MAX_EMERGENCY_CONTACTS,
  addEmergencyContactSchema,
  deleteEmergencyContactSchema,
  makePrimaryEmergencyContactSchema,
  updateEmergencyContactSchema,
  deletePumpSchema,
  assignPumpOperatorSchema,
  createOperatorSchema,
  createPumpSchema,
  deleteOperatorSchema,
  updateOperatorSchema,
  updatePumpSchema,
  setPumpBranchSchema,
} from '@/features/fleet/schemas';

const FLEET_EDITORS = ['owner', 'admin', 'dispatcher', 'mechanic'] as const;
const CREW_EDITORS = ['owner', 'admin', 'dispatcher'] as const;

function revalidateFleet() {
  revalidatePath('/pumps');
  revalidatePath('/operators');
  revalidatePath('/schedule');
}

type PumpInput = {
  unitNumber: string;
  make: string | null;
  model: string | null;
  year: number | null;
  type: 'boom_pump' | 'line_pump';
  boomSize: number | null;
  horizontalReach: number | null;
  hourlyRate: number | null;
  minHours: number | null;
  defaultOperatorId: string | null;
  branchId: string | null;
  status: 'available' | 'maintenance';
  maintenanceNote: string | null;
  availableAgainOn: string | null;
  inspectionDate: string | null;
};

function pumpRecord(input: PumpInput) {
  return {
    equipment_number: input.unitNumber,
    make: input.make,
    model: input.model,
    model_year: input.year,
    type: input.type,
    boom_length_m: input.type === 'boom_pump' ? input.boomSize : null,
    horizontal_reach_ft: input.horizontalReach,
    hourly_rate_override: input.hourlyRate,
    min_hours_override: input.minHours,
    default_operator_id: input.defaultOperatorId,
    branch_id: input.branchId,
    status: input.status,
    notes: input.status === 'maintenance' ? input.maintenanceNote : null,
    available_again_on: input.status === 'maintenance' ? input.availableAgainOn : null,
    next_inspection_due: input.inspectionDate,
  };
}

// ── Pumps ───────────────────────────────────────────────────────

export const createPump = authedAction({
  schema: createPumpSchema,
  roles: FLEET_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('equipment')
      .insert(pumpRecord(input))
      .select('id')
      .single();
    if (error) throw error;
    revalidateFleet();
    return { id: data.id };
  },
});

export const updatePump = authedAction({
  schema: updatePumpSchema,
  roles: FLEET_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('equipment')
      .update(pumpRecord(input))
      .eq('id', input.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidateFleet();
    return { id: input.id };
  },
});

/** The quick branch editor on a pump: moves it to another branch, whose board then shows it. */
export const setPumpBranch = authedAction({
  schema: setPumpBranchSchema,
  roles: FLEET_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('equipment')
      .update({ branch_id: input.branchId })
      .eq('id', input.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidateFleet();
    return { id: input.id };
  },
});

/** Soft delete: the pump is hidden from the fleet but its record and history are kept. */
export const deletePump = authedAction({
  schema: deletePumpSchema,
  roles: FLEET_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('equipment')
      .update({ is_active: false })
      .eq('id', input.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidateFleet();
    return { id: input.id };
  },
});

export const assignPumpOperator = authedAction({
  schema: assignPumpOperatorSchema,
  roles: FLEET_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('equipment')
      .update({ default_operator_id: input.operatorId })
      .eq('id', input.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidateFleet();
    return { id: input.id };
  },
});

// ── Operators ───────────────────────────────────────────────────

/**
 * One phone number and one email per person: the operator app signs in by phone.
 * Throws with a message naming who already has it. Deleted people don't count.
 * A unique index (0027) backs this up if two saves race.
 */
async function assertPhoneAndEmailFree(
  supabase: SupabaseClient<Database>,
  contact: { phone: string | null; email: string | null; exceptId?: string },
) {
  const checks = [
    contact.phone ? { field: 'phone', column: 'phone', value: contact.phone, label: 'phone number' } : null,
    contact.email ? { field: 'email', column: 'email', value: contact.email, label: 'email' } : null,
  ].filter((c) => c !== null);

  const fieldErrors: Record<string, string[]> = {};
  for (const check of checks) {
    let query = supabase
      .from('employees')
      .select('first_name, last_name')
      .neq('status', 'terminated')
      .ilike(check.column, check.value.replace(/[\\%_]/g, '\\$&'))
      .limit(1);
    if (contact.exceptId) query = query.neq('id', contact.exceptId);
    const { data, error } = await query;
    if (error) throw error;
    const owner = data?.[0];
    if (owner) {
      const name = `${owner.first_name} ${owner.last_name}`.trim();
      fieldErrors[check.field] = [`This ${check.label} is already used by ${name}.`];
    }
  }
  if (Object.keys(fieldErrors).length > 0) throw new FieldConflictError(fieldErrors);
}

export const createOperator = authedAction({
  schema: createOperatorSchema,
  roles: CREW_EDITORS,
  run: async ({ input, supabase }) => {
    await assertPhoneAndEmailFree(supabase, { phone: input.phone, email: input.email });
    const { data, error } = await supabase
      .from('employees')
      .insert({
        first_name: input.firstName,
        last_name: input.lastName,
        job_title: input.role,
        phone: input.phone,
        email: input.email,
        branch_id: input.branchId,
        home_yard_id: input.homeYardId,
        cdl_expires_on: input.cdlExpiresOn,
        medical_cert_expires_on: input.medicalCertExpiresOn,
        is_operator: true,
        status: 'active',
      })
      .select('id')
      .single();
    if (error) throw error;

    if (input.defaultPumpId) {
      const link = await supabase
        .from('equipment')
        .update({ default_operator_id: data.id })
        .eq('id', input.defaultPumpId);
      if (link.error) throw link.error;
    }

    revalidateFleet();
    return { id: data.id };
  },
});

export const updateOperator = authedAction({
  schema: updateOperatorSchema,
  roles: CREW_EDITORS,
  run: async ({ input, supabase }) => {
    await assertPhoneAndEmailFree(supabase, { phone: input.phone, email: input.email, exceptId: input.id });
    const { data, error } = await supabase
      .from('employees')
      .update({
        first_name: input.firstName,
        last_name: input.lastName,
        job_title: input.role,
        phone: input.phone,
        email: input.email,
        branch_id: input.branchId,
        home_yard_id: input.homeYardId,
        cdl_expires_on: input.cdlExpiresOn,
        medical_cert_expires_on: input.medicalCertExpiresOn,
        status: input.isActive ? 'active' : 'inactive',
      })
      .eq('id', input.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();

    // The default pump lives on the pump: clear this operator's old pump, then set the new one.
    const clear = await supabase
      .from('equipment')
      .update({ default_operator_id: null })
      .eq('default_operator_id', input.id);
    if (clear.error) throw clear.error;
    if (input.defaultPumpId) {
      const link = await supabase
        .from('equipment')
        .update({ default_operator_id: input.id })
        .eq('id', input.defaultPumpId);
      if (link.error) throw link.error;
    }

    revalidateFleet();
    return { id: input.id };
  },
});

/** Soft delete: the operator leaves the roster and their open jobs show "needs operator". */
export const deleteOperator = authedAction({
  schema: deleteOperatorSchema,
  roles: CREW_EDITORS,
  run: async ({ input, supabase }) => {
    const { error } = await supabase.rpc('delete_operator', { p_id: input.id });
    if (error) throw error;
    revalidateFleet();
    revalidatePath('/schedule');
    revalidatePath('/orders');
    return { id: input.id };
  },
});

function revalidateOperator(employeeId: string) {
  revalidatePath(`/operators/${employeeId}`);
}

/** Adds an emergency contact at the end of the operator's list (the first one is the primary). */
export const addEmergencyContact = authedAction({
  schema: addEmergencyContactSchema,
  roles: CREW_EDITORS,
  run: async ({ input, supabase }) => {
    const existing = await supabase
      .from('employee_emergency_contacts')
      .select('sort_order')
      .eq('employee_id', input.employeeId)
      .order('sort_order', { ascending: false });
    if (existing.error) throw existing.error;
    if (existing.data.length >= MAX_EMERGENCY_CONTACTS) {
      throw new FieldConflictError({
        name: [`An operator can have up to ${MAX_EMERGENCY_CONTACTS} emergency contacts.`],
      });
    }

    const { data, error } = await supabase
      .from('employee_emergency_contacts')
      .insert({
        employee_id: input.employeeId,
        name: input.name,
        relationship: input.relationship,
        phone: input.phone,
        sort_order: (existing.data[0]?.sort_order ?? -1) + 1,
      })
      .select('id')
      .single();
    if (error) throw error;
    revalidateOperator(input.employeeId);
    return { id: data.id };
  },
});

export const updateEmergencyContact = authedAction({
  schema: updateEmergencyContactSchema,
  roles: CREW_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('employee_emergency_contacts')
      .update({ name: input.name, relationship: input.relationship, phone: input.phone })
      .eq('id', input.id)
      .select('employee_id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidateOperator(data[0].employee_id);
    return { id: input.id };
  },
});

/** A hard delete: the row is someone's private phone number, not a business record. */
export const deleteEmergencyContact = authedAction({
  schema: deleteEmergencyContactSchema,
  roles: CREW_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('employee_emergency_contacts')
      .delete()
      .eq('id', input.id)
      .select('employee_id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidateOperator(data[0].employee_id);
    return { id: input.id };
  },
});

/** Puts a contact first, so it shows as the primary one. */
export const makePrimaryEmergencyContact = authedAction({
  schema: makePrimaryEmergencyContactSchema,
  roles: CREW_EDITORS,
  run: async ({ input, supabase }) => {
    const target = await supabase
      .from('employee_emergency_contacts')
      .select('employee_id')
      .eq('id', input.id)
      .maybeSingle();
    if (target.error) throw target.error;
    if (!target.data) throw new NotFoundError();

    const first = await supabase
      .from('employee_emergency_contacts')
      .select('sort_order')
      .eq('employee_id', target.data.employee_id)
      .order('sort_order')
      .limit(1)
      .single();
    if (first.error) throw first.error;

    const { error } = await supabase
      .from('employee_emergency_contacts')
      .update({ sort_order: first.data.sort_order - 1 })
      .eq('id', input.id);
    if (error) throw error;
    revalidateOperator(target.data.employee_id);
    return { id: input.id };
  },
});
