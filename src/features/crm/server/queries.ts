import 'server-only';

import { z } from 'zod';

import { groupBy } from '@/lib/group-by';
import { readAll } from '@/server/read-all';
import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import {
  CONTACT_COLUMNS,
  CUSTOMER_COLUMNS,
  JOB_SITE_COLUMNS,
  LINK_COLUMNS,
  mapContactItem,
  mapCustomerDetail,
  mapCustomerListItem,
  mapJobSite,
  type ContactRow,
  type CustomerRow,
  type JobSiteRow,
  type LinkRow,
} from '@/features/crm/mappers';
import type {
  ContactItem,
  CustomerDetail,
  CustomerItem,
  CustomerOption,
  JobSiteItem,
} from '@/features/crm/types';

// All reads go through the user-scoped client, so RLS applies. Explicit column lists only.

const isUuid = (value: string) => z.string().uuid().safeParse(value).success;

export async function listCustomers(): Promise<CustomerItem[]> {
  const session = await requireSession();
  const supabase = await createClient();

  const [customers, links, contacts, sites] = await Promise.all([
    readAll((from, to) =>
      supabase.from('customers').select(CUSTOMER_COLUMNS).eq('is_active', true).order('business_name').order('id').range(from, to),
    ),
    readAll((from, to) => supabase.from('customer_contact_links').select(LINK_COLUMNS).order('id').range(from, to)),
    readAll((from, to) =>
      supabase.from('contacts').select(CONTACT_COLUMNS).is('deleted_at', null).order('id').range(from, to),
    ),
    readAll((from, to) =>
      supabase.from('job_sites').select('customer_id').eq('is_active', true).order('id').range(from, to),
    ),
  ]);

  const linksByCustomer = groupBy<LinkRow>(links, (l) => l.customer_id);
  const contactsById = new Map<string, ContactRow>(contacts.map((c) => [c.id, c]));
  const siteCounts = groupBy(sites, (s) => s.customer_id);

  return customers.map((row) =>
    mapCustomerListItem(
      row,
      linksByCustomer.get(row.id) ?? [],
      contactsById,
      siteCounts.get(row.id)?.length ?? 0,
      session.timezone,
    ),
  );
}

export async function listCustomerOptions(): Promise<CustomerOption[]> {
  await requireSession();
  const supabase = await createClient();
  const customers = await readAll((from, to) =>
    supabase.from('customers').select('id, business_name').eq('is_active', true).order('business_name').order('id').range(from, to),
  );
  return customers.map((c) => ({ value: c.id, label: c.business_name }));
}

export async function getCustomer(id: string): Promise<CustomerDetail | null> {
  if (!isUuid(id)) return null;
  const session = await requireSession();
  const supabase = await createClient();

  const { data: customer, error } = await supabase
    .from('customers')
    .select(CUSTOMER_COLUMNS)
    .eq('id', id)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw error;
  if (!customer) return null;

  const [links, sites] = await Promise.all([
    supabase.from('customer_contact_links').select(LINK_COLUMNS).eq('customer_id', id),
    supabase.from('job_sites').select(JOB_SITE_COLUMNS).eq('customer_id', id).eq('is_active', true).order('name'),
  ]);
  if (links.error) throw links.error;
  if (sites.error) throw sites.error;

  const contactIds = (links.data ?? []).map((l) => l.contact_id);
  const contacts = contactIds.length
    ? await supabase.from('contacts').select(CONTACT_COLUMNS).in('id', contactIds).eq('is_active', true)
    : { data: [] as ContactRow[], error: null };
  if (contacts.error) throw contacts.error;
  const contactsById = new Map<string, ContactRow>((contacts.data ?? []).map((c) => [c.id, c]));

  return mapCustomerDetail(
    customer as CustomerRow,
    links.data ?? [],
    contactsById,
    (sites.data ?? []) as JobSiteRow[],
    session.timezone,
  );
}

/** How many orders a customer has, deleted ones included: a customer with orders can't be deleted. */
export async function countCustomerOrders(customerId: string): Promise<number> {
  if (!isUuid(customerId)) return 0;
  await requireSession();
  const supabase = await createClient();
  const { count, error } = await supabase
    .from('jobs')
    .select('id', { count: 'exact', head: true })
    .eq('customer_id', customerId)
    // Deleted orders don't count: once they are all gone, the customer can be deleted too.
    .is('deleted_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function listContacts(): Promise<ContactItem[]> {
  const session = await requireSession();
  const supabase = await createClient();

  const [contacts, links, customers] = await Promise.all([
    readAll((from, to) =>
      supabase.from('contacts').select(CONTACT_COLUMNS).is('deleted_at', null).order('first_name').order('id').range(from, to),
    ),
    readAll((from, to) => supabase.from('customer_contact_links').select(LINK_COLUMNS).order('id').range(from, to)),
    readAll((from, to) =>
      supabase.from('customers').select('id, business_name').eq('is_active', true).order('id').range(from, to),
    ),
  ]);

  const linksByContact = groupBy<LinkRow>(links, (l) => l.contact_id);
  const customersById = new Map(customers.map((c) => [c.id, c]));

  return contacts.map((c) =>
    mapContactItem(c, linksByContact.get(c.id) ?? [], customersById, session.timezone),
  );
}

export async function getContact(id: string): Promise<ContactItem | null> {
  if (!isUuid(id)) return null;
  const session = await requireSession();
  const supabase = await createClient();

  const { data: contact, error } = await supabase
    .from('contacts')
    .select(CONTACT_COLUMNS)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!contact) return null;

  const { data: links, error: linksError } = await supabase
    .from('customer_contact_links')
    .select(LINK_COLUMNS)
    .eq('contact_id', id);
  if (linksError) throw linksError;
  const { data: customers, error: customersError } = await supabase
    .from('customers')
    .select('id, business_name')
    .in('id', links.map((link) => link.customer_id))
    .eq('is_active', true);
  if (customersError) throw customersError;
  const customersById = new Map(customers.map((c) => [c.id, c]));

  return mapContactItem(contact, links, customersById, session.timezone);
}

export async function listJobSites(customerId: string): Promise<JobSiteItem[]> {
  if (!isUuid(customerId)) return [];
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('job_sites')
    .select(JOB_SITE_COLUMNS)
    .eq('customer_id', customerId)
    .eq('is_active', true)
    .order('name');
  if (error) throw error;
  return (data ?? []).map((row) => mapJobSite(row as JobSiteRow));
}
