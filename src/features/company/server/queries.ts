import 'server-only';

import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';
import { formatE164 } from '@/lib/phone';
import type { CompanyProfile } from '@/features/company/types';
import { routableAddress, type AddressParts } from '@/features/company/shop-address';

/** An address to drive from, with its Google map point when one was saved. */
export interface ShopPlace {
  address: string;
  latitude: number | null;
  longitude: number | null;
}

function shopPlace(row: AddressParts & { latitude: number | null; longitude: number | null }): ShopPlace | null {
  const address = routableAddress(row);
  return address ? { address, latitude: row.latitude, longitude: row.longitude } : null;
}
import { toVolumeUnit, type VolumeUnit } from '@/features/company/volume';
import { toBrandTheme, type BrandTheme } from '@/features/company/brand-theme';

/** The public link to the company logo, or null when none is uploaded. */
export async function getCompanyLogoUrl(): Promise<string | null> {
  const session = await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('companies')
    .select('logo_path')
    .eq('id', session.companyId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.logo_path) return null;
  return supabase.storage.from('company-logos').getPublicUrl(data.logo_path).data.publicUrl;
}

/**
 * The yard pumps leave from and return to: the HQ branch, else another branch, else the company address.
 * Only an address with a street or town counts, so a branch saved with just its state is skipped.
 */
export async function getShopAddress(): Promise<ShopPlace | null> {
  const session = await requireSession();
  const supabase = await createClient();

  const { data: branches, error: branchError } = await supabase
    .from('branches')
    .select('address_line_1, city, state, postal_code, latitude, longitude')
    .eq('is_active', true)
    .is('deleted_at', null)
    .order('is_hq', { ascending: false });
  if (branchError) throw branchError;
  for (const branch of branches ?? []) {
    const place = shopPlace(branch);
    if (place) return place;
  }

  const { data: company, error } = await supabase
    .from('companies')
    .select('address_line_1, city, state, postal_code, latitude, longitude')
    .eq('id', session.companyId)
    .maybeSingle();
  if (error) throw error;
  return company ? shopPlace(company) : null;
}

/** The address of the branch a pump works out of, or null when it has none (or none Google can route from). */
export async function getPumpBranchAddress(pumpId: string): Promise<ShopPlace | null> {
  await requireSession();
  const supabase = await createClient();
  const { data: pump, error } = await supabase.from('equipment').select('branch_id').eq('id', pumpId).maybeSingle();
  if (error) throw error;
  if (!pump?.branch_id) return null;
  const { data: branch, error: branchError } = await supabase
    .from('branches')
    .select('address_line_1, city, state, postal_code, latitude, longitude')
    .eq('id', pump.branch_id)
    .eq('is_active', true)
    .is('deleted_at', null)
    .maybeSingle();
  if (branchError) throw branchError;
  return branch ? shopPlace(branch) : null;
}

/** The company profile shown in Settings > Company. Read through the user client, so RLS applies. */
export async function getCompanyProfile(): Promise<CompanyProfile> {
  const session = await requireSession();
  const supabase = await createClient();
  const [company, settings] = await Promise.all([
    supabase
      .from('companies')
      .select('display_name, legal_name, phone, email, website, address_line_1, address_line_2, city, state, postal_code, latitude, longitude, logo_text')
      .eq('id', session.companyId)
      .single(),
    supabase.from('company_settings').select('use_address_on_invoices, terms_url').eq('company_id', session.companyId).maybeSingle(),
  ]);
  if (company.error) throw company.error;
  const c = company.data;
  return {
    companyName: c.display_name,
    legalBusinessName: c.legal_name,
    phone: formatE164(c.phone),
    email: c.email ?? '',
    website: c.website ?? '',
    logoText: c.logo_text ?? '',
    streetAddress: c.address_line_1 ?? '',
    suiteUnit: c.address_line_2 ?? '',
    city: c.city ?? '',
    state: c.state ?? '',
    zipCode: c.postal_code ?? '',
    latitude: c.latitude,
    longitude: c.longitude,
    useAddressOnInvoices: settings.data?.use_address_on_invoices ?? false,
    termsUrl: settings.data?.terms_url ?? '',
  };
}

/** Yards or meters, from Settings > Company. Every volume in the app is shown in this unit. */
export async function getVolumeUnit(): Promise<VolumeUnit> {
  const session = await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('company_settings')
    .select('volume_unit')
    .eq('company_id', session.companyId)
    .maybeSingle();
  if (error) throw error;
  return toVolumeUnit(data?.volume_unit);
}

/** The company's color theme. Every user of the company sees the same one. */
export async function getBrandTheme(): Promise<BrandTheme> {
  const session = await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('company_settings')
    .select('brand_theme')
    .eq('company_id', session.companyId)
    .maybeSingle();
  if (error) throw error;
  return toBrandTheme(data?.brand_theme);
}
