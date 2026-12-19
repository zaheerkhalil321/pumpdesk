'use server';

import { revalidatePath } from 'next/cache';

import { authedAction } from '@/server/action';
import { NotFoundError, StaleVersionError } from '@/server/errors';
import {
  deleteContactSchema,
  deleteCustomerSchema,
  deleteJobSiteSchema,
  createContactSchema,
  createCustomerSchema,
  createJobSiteSchema,
  findContactsByPhoneSchema,
  linkContactSchema,
  unlinkContactSchema,
  updateContactLinkSchema,
  updateContactSchema,
  updateCustomerSchema,
  setCustomerSignatureSchema,
  updateJobSiteSchema,
} from '@/features/crm/schemas';
import { coordsColumns } from '@/features/places/coords';
import type { Database } from '@/types/database.types';
import type { SupabaseClient } from '@supabase/supabase-js';

const CRM_EDITORS = ['owner', 'admin', 'dispatcher', 'office', 'accountant'] as const;

function revalidateCrm(customerId?: string, contactId?: string) {
  revalidatePath('/customers');
  revalidatePath('/contacts');
  if (customerId) revalidatePath(`/customers/${customerId}`);
  if (contactId) revalidatePath(`/contacts/${contactId}`);
}

/** Splits "Jane van Doe" into first and last name. A single word is the first name. */
function splitName(full: string): { first: string; last: string | null } {
  const [first = '', ...rest] = full.trim().split(/\s+/);
  return { first, last: rest.length ? rest.join(' ') : null };
}

// ── Customers ───────────────────────────────────────────────────

/** Address columns: the customer's address, and the billing address (the same one unless told otherwise). */
function customerAddressColumns(input: {
  addressLine1?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  billingSameAsAddress: boolean;
  billingAddressLine1?: string | null;
  billingCity?: string | null;
  billingState?: string | null;
  billingPostalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}) {
  const same = input.billingSameAsAddress;
  return {
    ...coordsColumns(input.latitude, input.longitude),
    address_line_1: input.addressLine1 ?? null,
    city: input.city ?? null,
    state: input.state ?? null,
    postal_code: input.postalCode ?? null,
    billing_same_as_address: same,
    billing_address_line_1: (same ? input.addressLine1 : input.billingAddressLine1) ?? null,
    billing_city: (same ? input.city : input.billingCity) ?? null,
    billing_state: (same ? input.state : input.billingState) ?? null,
    billing_postal_code: (same ? input.postalCode : input.billingPostalCode) ?? null,
  };
}

export const createCustomer = authedAction({
  schema: createCustomerSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('customers')
      .insert({
        business_name: input.businessName,
        phone: input.phone ?? null,
        email: input.email ?? null,
        extra_emails: input.extraEmails,
        ...customerAddressColumns(input),
        status: input.status,
        require_signature: input.requireSignature,
      })
      .select('id')
      .single();
    if (error) throw error;

    // The lead contact is optional. If it fails the customer is still saved.
    let contactSaved = true;
    if (input.contactName) {
      const { first, last } = splitName(input.contactName);
      const contact = await supabase
        .from('contacts')
        .insert({
          first_name: first,
          last_name: last,
          phone: input.phone ?? null,
          email: input.email ?? null,
        })
        .select('id')
        .single();
      const link = contact.data
        ? await supabase.from('customer_contact_links').insert({
            customer_id: data.id,
            contact_id: contact.data.id,
            roles: ['Primary contact'],
            is_primary: true,
            receives_job_confirmations: true,
          })
        : null;
      contactSaved = !contact.error && !link?.error;
    }

    revalidateCrm(data.id);
    return { id: data.id, contactSaved };
  },
});

export const updateCustomer = authedAction({
  schema: updateCustomerSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('customers')
      .update({
        business_name: input.businessName,
        phone: input.phone,
        email: input.email,
        extra_emails: input.extraEmails,
        ...customerAddressColumns(input),
        status: input.status,
        require_signature: input.requireSignature,
      })
      .eq('id', input.id)
      .eq('version', input.version)
      .select('id, version');
    if (error) throw error;
    if (!data || data.length === 0) throw new StaleVersionError();

    revalidateCrm(input.id);
    return { id: input.id, version: data[0].version };
  },
});

/** The signature switch on a customer's page: turns "signature on work tickets" on or off. */
export const setCustomerSignature = authedAction({
  schema: setCustomerSignatureSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('customers')
      .update({ require_signature: input.requireSignature })
      .eq('id', input.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidateCrm(input.id);
    return { id: input.id };
  },
});

/** Delete customer: owners and admins, and only when the customer has no orders (else mark them Inactive). */
export const deleteCustomer = authedAction({
  schema: deleteCustomerSchema,
  roles: ['owner', 'admin'],
  run: async ({ input, supabase }) => {
    const { error } = await supabase.rpc('delete_customer', { p_customer: input.id });
    if (error) throw error;
    revalidateCrm(input.id);
    revalidatePath('/orders/new');
    revalidatePath('/schedule');
    return { id: input.id };
  },
});

// ── Contacts ────────────────────────────────────────────────────

export const createContact = authedAction({
  schema: createContactSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('contacts')
      .insert({
        first_name: input.firstName,
        last_name: input.lastName,
        job_title: input.jobTitle ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        phone_type: input.phoneType,
      })
      .select('id')
      .single();
    if (error) throw error;

    if (input.customerId) {
      const roles = input.roles.length ? input.roles : ['Site contact'];
      const link = await supabase.from('customer_contact_links').insert({
        customer_id: input.customerId,
        contact_id: data.id,
        roles,
        is_primary: roles.includes('Primary contact'),
        receives_invoices: roles.includes('Invoicing'),
      });
      if (link.error) throw link.error;
    }

    revalidateCrm(input.customerId, data.id);
    return { id: data.id };
  },
});

/** Active contacts that already use this phone number, so the form can ask before adding another. */
export const findContactsByPhone = authedAction({
  schema: findContactsByPhoneSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    if (!input.phone) return [];
    const { data, error } = await supabase
      .from('contacts')
      .select('id, first_name, last_name')
      .eq('phone', input.phone)
      .eq('is_active', true)
      .limit(5);
    if (error) throw error;
    return data.map((c) => ({
      id: c.id,
      name: [c.first_name, c.last_name].filter(Boolean).join(' '),
    }));
  },
});

export const updateContact = authedAction({
  schema: updateContactSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('contacts')
      .update({
        first_name: input.firstName,
        last_name: input.lastName,
        job_title: input.jobTitle,
        email: input.email,
        phone: input.phone,
        phone_type: input.phoneType,
        is_active: input.isActive,
      })
      .eq('id', input.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();

    revalidateCrm(undefined, input.id);
    return { id: input.id };
  },
});

// ── Contact <-> customer links ──────────────────────────────────

export const linkContactToCustomer = authedAction({
  schema: linkContactSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const roles = input.roles.length ? input.roles : ['Site contact'];

    const existing = await supabase
      .from('customer_contact_links')
      .select('id')
      .eq('customer_id', input.customerId)
      .eq('contact_id', input.contactId)
      .maybeSingle();
    if (existing.error) throw existing.error;

    const result = existing.data
      ? await supabase
          .from('customer_contact_links')
          .update({ roles, is_primary: roles.includes('Primary contact') })
          .eq('id', existing.data.id)
      : await supabase.from('customer_contact_links').insert({
          customer_id: input.customerId,
          contact_id: input.contactId,
          roles,
          is_primary: roles.includes('Primary contact'),
          receives_invoices: roles.includes('Invoicing'),
        });
    if (result.error) throw result.error;

    revalidateCrm(input.customerId, input.contactId);
    return { customerId: input.customerId, contactId: input.contactId };
  },
});

export const unlinkContactFromCustomer = authedAction({
  schema: unlinkContactSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { error } = await supabase.from('customer_contact_links').delete().eq('id', input.linkId);
    if (error) throw error;
    revalidateCrm();
    return { linkId: input.linkId };
  },
});

export const updateContactLink = authedAction({
  schema: updateContactLinkSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const changes = {
      ...(input.roles !== undefined && { roles: input.roles }),
      ...(input.isPrimary !== undefined && { is_primary: input.isPrimary }),
      ...(input.receivesJobConfirmations !== undefined && {
        receives_job_confirmations: input.receivesJobConfirmations,
      }),
      ...(input.receivesInvoices !== undefined && { receives_invoices: input.receivesInvoices }),
    };
    const { error } = await supabase.from('customer_contact_links').update(changes).eq('id', input.linkId);
    if (error) throw error;
    revalidateCrm();
    return { linkId: input.linkId };
  },
});

// ── Job sites ───────────────────────────────────────────────────

export const createJobSite = authedAction({
  schema: createJobSiteSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('job_sites')
      .insert({
        customer_id: input.customerId,
        name: input.name,
        address_line_1: input.addressLine1,
        city: input.city,
        state: input.state,
        postal_code: input.postalCode,
        ...coordsColumns(input.latitude, input.longitude),
        timezone: input.timezone,
      })
      .select('id')
      .single();
    if (error) throw error;
    revalidateCrm(input.customerId);
    return { id: data.id };
  },
});

/**
 * The map point to save when a job site is edited. A point sent with the edit is saved. An edited
 * address sent without one clears the old point, which belonged to the previous address. An edit
 * that leaves the address as it was keeps the point.
 */
async function siteCoordsToSave(
  supabase: SupabaseClient<Database>,
  input: {
    id: string;
    addressLine1: string | null;
    city: string;
    state: string;
    latitude?: number | null;
    longitude?: number | null;
  },
) {
  if (input.latitude != null && input.longitude != null) return coordsColumns(input.latitude, input.longitude);
  const { data, error } = await supabase
    .from('job_sites')
    .select('address_line_1, city, state')
    .eq('id', input.id)
    .maybeSingle();
  if (error) throw error;
  const same =
    data &&
    (data.address_line_1 ?? null) === input.addressLine1 &&
    data.city === input.city &&
    data.state === input.state;
  return same ? {} : coordsColumns(null, null);
}

export const updateJobSite = authedAction({
  schema: updateJobSiteSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('job_sites')
      .update({
        name: input.name,
        address_line_1: input.addressLine1,
        city: input.city,
        state: input.state,
        postal_code: input.postalCode,
        ...(await siteCoordsToSave(supabase, input)),
        timezone: input.timezone,
      })
      .eq('id', input.id)
      .select('customer_id');
    if (error) throw error;
    revalidateCrm(data?.[0]?.customer_id ?? undefined);
    return { id: input.id };
  },
});

/**
 * Soft delete: the contact leaves every list and picker, but the record is kept so
 * old orders still show the name. Also marks them inactive, so they get no texts.
 */
export const deleteContact = authedAction({
  schema: deleteContactSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('contacts')
      .update({ is_active: false, deleted_at: new Date().toISOString() })
      .eq('id', input.id)
      .is('deleted_at', null)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) throw new NotFoundError();
    revalidateCrm(undefined, input.id);
    revalidatePath('/customers', 'layout');
    return { id: input.id };
  },
});

/** Soft delete: the site is hidden but its record is kept. */
export const deleteJobSite = authedAction({
  schema: deleteJobSiteSchema,
  roles: CRM_EDITORS,
  run: async ({ input, supabase }) => {
    const { data, error } = await supabase
      .from('job_sites')
      .update({ is_active: false })
      .eq('id', input.id)
      .select('customer_id');
    if (error) throw error;
    revalidateCrm(data?.[0]?.customer_id ?? undefined);
    return { id: input.id };
  },
});
