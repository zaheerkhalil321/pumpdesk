import { z } from 'zod';

/** The color themes a company can pick. The database allows exactly these (migration 0041). */
export const BRAND_THEME_IDS = ['teal', 'orange', 'slate', 'blue'] as const;

export type BrandTheme = (typeof BRAND_THEME_IDS)[number];

export const DEFAULT_BRAND_THEME: BrandTheme = 'teal';

export function toBrandTheme(value: unknown): BrandTheme {
  return typeof value === 'string' && (BRAND_THEME_IDS as readonly string[]).includes(value)
    ? (value as BrandTheme)
    : DEFAULT_BRAND_THEME;
}

export const brandThemeSchema = z.object({ theme: z.enum(BRAND_THEME_IDS) });
