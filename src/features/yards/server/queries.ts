import 'server-only';

import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import type { YardItem, YardOption } from '@/features/yards/types';

/** Active yards first, then inactive ones. Read through the user client, so RLS applies. */
export async function listYards(): Promise<YardItem[]> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('yards')
    .select('id, branch_id, name, address, latitude, longitude, is_active')
    .order('is_active', { ascending: false })
    .order('name');
  if (error) throw error;
  return (data ?? []).map((y) => ({
    id: y.id,
    branchId: y.branch_id,
    name: y.name,
    address: y.address,
    latitude: y.latitude,
    longitude: y.longitude,
    isActive: y.is_active,
  }));
}

/** The home yard of an operator, or null when they have none. */
export async function getOperatorYard(
  employeeId: string,
): Promise<{ name: string; address: string; latitude: number | null; longitude: number | null } | null> {
  await requireSession();
  const supabase = await createClient();
  const { data: employee, error } = await supabase
    .from('employees')
    .select('home_yard_id')
    .eq('id', employeeId)
    .maybeSingle();
  if (error) throw error;
  if (!employee?.home_yard_id) return null;
  const { data: yard, error: yardError } = await supabase
    .from('yards')
    .select('name, address, latitude, longitude, branch_id')
    .eq('id', employee.home_yard_id)
    .eq('is_active', true)
    .maybeSingle();
  if (yardError) throw yardError;
  if (!yard) return null;
  // A yard under an inactive or deleted branch is not used: drive time then starts from a working branch.
  if (yard.branch_id && !(await openBranchIds(supabase)).has(yard.branch_id)) return null;
  return { name: yard.name, address: yard.address, latitude: yard.latitude, longitude: yard.longitude };
}

/** Ids of the branches that are active and not deleted. */
async function openBranchIds(supabase: Awaited<ReturnType<typeof createClient>>): Promise<Set<string>> {
  const { data, error } = await supabase.from('branches').select('id').eq('is_active', true).is('deleted_at', null);
  if (error) throw error;
  return new Set((data ?? []).map((b) => b.id));
}

/** The yards an operator can pick as "Home yard": active, and under a branch that is still running. */
export async function listYardOptions(): Promise<YardOption[]> {
  const [yards, open] = await Promise.all([listYards(), createClient().then(openBranchIds)]);
  return yards
    .filter((y) => y.isActive && (!y.branchId || open.has(y.branchId)))
    .map((y) => ({ value: y.id, label: y.name }));
}
