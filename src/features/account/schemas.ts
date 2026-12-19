import { z } from 'zod';

import type { Database } from '@/types/database.types';

/** Everyone who can sign in to the dashboard can change their own name. */
export const ACCOUNT_EDITORS: readonly Database['public']['Enums']['membership_role'][] = [
  'owner',
  'admin',
  'dispatcher',
  'office',
  'operator',
  'mechanic',
  'accountant',
  'read_only',
];

export const updateMyNameSchema = z
  .object({
    fullName: z.string().trim().min(1, 'Enter your name').max(80, 'Keep it under 80 characters'),
  })
  .strict();

export type UpdateMyNameInput = z.infer<typeof updateMyNameSchema>;
