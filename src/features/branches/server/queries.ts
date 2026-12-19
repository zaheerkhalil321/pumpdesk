import 'server-only';

import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import { formatE164 } from '@/lib/phone';
import { timezoneForState } from '@/lib/us-timezones';
import { monogramOf } from '@/features/branches/code';
import type { BranchItem, Workspace } from '@/features/branches/types';

/** How each role reads under the user's name in the sidebar. The owner reads as Admin, as Jessie asked. */
export const ROLE_LABELS: Record<Awaited<ReturnType<typeof requireSession>>['role'], string> = {
  owner: 'Admin',
  admin: 'Admin',
  dispatcher: 'Dispatcher',
  office: 'Office',
  operator: 'Operator',
  mechanic: 'Mechanic',
  accountant: 'Accountant',
  read_only: 'View only',
};

/** The main branch first, then active ones by name, then inactive ones. Read through the user client, so RLS applies. */
export async function listBranches(): Promise<BranchItem[]> {
  const session = await requireSession();
  const supabase = await createClient();
  const [branches, pumps] = await Promise.all([
    supabase
      .from('branches')
      .select('id, name, code, address_line_1, city, state, postal_code, timezone, latitude, longitude, phone, is_hq, is_active')
      .is('deleted_at', null)
      .order('is_hq', { ascending: false })
      .order('is_active', { ascending: false })
      .order('name'),
    supabase.from('equipment').select('branch_id').eq('is_active', true).not('branch_id', 'is', null),
  ]);
  if (branches.error) throw branches.error;
  if (pumps.error) throw pumps.error;

  const pumpCounts = new Map<string, number>();
  for (const pump of pumps.data ?? []) {
    if (pump.branch_id) pumpCounts.set(pump.branch_id, (pumpCounts.get(pump.branch_id) ?? 0) + 1);
  }
  return (branches.data ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    code: b.code,
    streetAddress: b.address_line_1 ?? '',
    city: b.city ?? '',
    state: b.state ?? '',
    zipCode: b.postal_code ?? '',
    timezone: b.timezone ?? timezoneForState(b.state) ?? session.timezone,
    latitude: b.latitude === null ? null : Number(b.latitude),
    longitude: b.longitude === null ? null : Number(b.longitude),
    phone: formatE164(b.phone),
    isHq: b.is_hq,
    isActive: b.is_active,
    pumpCount: pumpCounts.get(b.id) ?? 0,
  }));
}

/** The company name and its active branches, main branch first, for the sidebar. */
export async function getWorkspace(): Promise<Workspace> {
  const session = await requireSession();
  const supabase = await createClient();
  const [company, branches, me, claims] = await Promise.all([
    supabase.from('companies').select('display_name').eq('id', session.companyId).maybeSingle(),
    supabase
      .from('branches')
      .select('id, name, code, city, state, timezone, is_hq')
      .eq('is_active', true)
      .is('deleted_at', null)
      .order('is_hq', { ascending: false })
      .order('name'),
    supabase.from('app_users').select('full_name').eq('id', session.userId).maybeSingle(),
    supabase.auth.getClaims(),
  ]);
  if (company.error) throw company.error;
  if (branches.error) throw branches.error;
  const companyName = company.data?.display_name ?? 'PumpDesk';
  const email = typeof claims.data?.claims?.email === 'string' ? claims.data.claims.email : '';
  const userName = me.data?.full_name?.trim() || email.split('@')[0] || 'You';
  return {
    companyName,
    monogram: monogramOf(companyName),
    branches: (branches.data ?? []).map((b) => ({
      id: b.id,
      name: b.name,
      code: b.code,
      place: [b.city, b.state].filter(Boolean).join(', '),
      timezone: b.timezone ?? timezoneForState(b.state) ?? session.timezone,
      isHq: b.is_hq,
    })),
    user: { name: userName, initials: monogramOf(userName), roleLabel: ROLE_LABELS[session.role] },
  };
}
