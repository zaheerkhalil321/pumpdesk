'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';

import { authedAction } from '@/server/action';
import { actionError, mapError } from '@/server/errors';
import { updateCompanyProfileSchema } from '@/features/company/schemas';
import type { ActionResult } from '@/server/action';
import { getSession } from '@/server/session';
import { createClient } from '@/server/supabase';
import { detectLogoType, LOGO_MAX_BYTES } from '@/features/company/logo';
import { volumeUnitSchema } from '@/features/company/volume';
import { brandThemeSchema } from '@/features/company/brand-theme';
import { coordsColumns } from '@/features/places/coords';

const BUCKET = 'company-logos';
const LOGO_EDITORS = ['owner', 'admin'] as const;

const invalid = (message: string): ActionResult<never> => ({
  ok: false,
  ...actionError('VALIDATION'),
  message,
});

/** Saves a new company logo. Takes a FormData with one `logo` file. */
export async function uploadCompanyLogo(formData: FormData): Promise<ActionResult<{ logoUrl: string }>> {
  const session = await getSession();
  if (!session) return { ok: false, ...actionError('UNAUTHENTICATED') };
  if (!LOGO_EDITORS.includes(session.role as (typeof LOGO_EDITORS)[number])) {
    return { ok: false, ...actionError('FORBIDDEN') };
  }

  const file = formData.get('logo');
  if (!(file instanceof File) || file.size === 0) return invalid('Choose an image file.');
  if (file.size > LOGO_MAX_BYTES) return invalid('The logo must be 2 MB or smaller.');

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectLogoType(bytes);
  if (!type) return invalid('The logo must be a PNG, JPG or WebP image.');

  try {
    const supabase = await createClient();
    const { data: current, error: readError } = await supabase
      .from('companies')
      .select('logo_path')
      .eq('id', session.companyId)
      .maybeSingle();
    if (readError) throw readError;

    // A fresh name each time, so browsers never show the old logo from cache.
    const path = `${session.companyId}/logo-${randomUUID()}.${type.extension}`;
    const upload = await supabase.storage.from(BUCKET).upload(path, bytes, {
      contentType: type.mime,
      cacheControl: '31536000',
    });
    if (upload.error) throw upload.error;

    const { error: saveError } = await supabase
      .from('companies')
      .update({ logo_path: path })
      .eq('id', session.companyId);
    if (saveError) {
      await supabase.storage.from(BUCKET).remove([path]);
      throw saveError;
    }
    if (current?.logo_path) await supabase.storage.from(BUCKET).remove([current.logo_path]);

    revalidatePath('/', 'layout');
    return { ok: true, data: { logoUrl: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl } };
  } catch (error) {
    return { ok: false, ...mapError(error) };
  }
}

/** Removes the company logo and deletes its file. */
export async function removeCompanyLogo(): Promise<ActionResult<null>> {
  const session = await getSession();
  if (!session) return { ok: false, ...actionError('UNAUTHENTICATED') };
  if (!LOGO_EDITORS.includes(session.role as (typeof LOGO_EDITORS)[number])) {
    return { ok: false, ...actionError('FORBIDDEN') };
  }

  try {
    const supabase = await createClient();
    const { data: current, error: readError } = await supabase
      .from('companies')
      .select('logo_path')
      .eq('id', session.companyId)
      .maybeSingle();
    if (readError) throw readError;

    const { error } = await supabase.from('companies').update({ logo_path: null }).eq('id', session.companyId);
    if (error) throw error;
    if (current?.logo_path) await supabase.storage.from(BUCKET).remove([current.logo_path]);

    revalidatePath('/', 'layout');
    return { ok: true, data: null };
  } catch (error) {
    return { ok: false, ...mapError(error) };
  }
}

/** Saves the company profile from Settings > Company. Owners and admins only. */
export const updateCompanyProfile = authedAction({
  schema: updateCompanyProfileSchema,
  roles: LOGO_EDITORS,
  run: async ({ input, session, supabase }) => {
    const { error } = await supabase
      .from('companies')
      .update({
        display_name: input.companyName,
        legal_name: input.legalBusinessName,
        phone: input.phone,
        email: input.email,
        website: input.website,
        address_line_1: input.streetAddress,
        address_line_2: input.suiteUnit,
        city: input.city,
        state: input.state,
        postal_code: input.zipCode,
        ...coordsColumns(input.latitude, input.longitude),
      })
      .eq('id', session.companyId);
    if (error) throw error;

    const settings = await supabase
      .from('company_settings')
      .update({ use_address_on_invoices: input.useAddressOnInvoices, terms_url: input.termsUrl })
      .eq('company_id', session.companyId);
    if (settings.error) throw settings.error;

    revalidatePath('/settings');
    return { saved: true };
  },
});

/** Saves yards or meters from Settings > Company. Owners and admins only. */
export const updateVolumeUnit = authedAction({
  schema: volumeUnitSchema,
  roles: LOGO_EDITORS,
  run: async ({ input, session, supabase }) => {
    const { error } = await supabase
      .from('company_settings')
      .update({ volume_unit: input.unit })
      .eq('company_id', session.companyId);
    if (error) throw error;
    revalidatePath('/', 'layout');
    return { unit: input.unit };
  },
});

/** Owner and admin pick the company's color theme; it changes for every user of the company. */
export const updateBrandTheme = authedAction({
  schema: brandThemeSchema,
  roles: LOGO_EDITORS,
  run: async ({ input, session, supabase }) => {
    const { error } = await supabase
      .from('company_settings')
      .update({ brand_theme: input.theme })
      .eq('company_id', session.companyId);
    if (error) throw error;
    revalidatePath('/', 'layout');
    return { theme: input.theme };
  },
});
