import { z } from 'zod';

import { COORDS_PAIR_MESSAGE, coordsFields, coordsPairRule } from '@/features/places/coords';

const name = z.string().trim().min(1, 'Yard name is required').max(120, 'Keep this under 120 characters');
const address = z
  .string()
  .trim()
  .min(5, 'Enter the full address')
  .max(200, 'Keep this under 200 characters');

const branchId = z.string().uuid({ message: 'Pick the branch this yard belongs to' });

const coordsPair = { message: COORDS_PAIR_MESSAGE, path: ['latitude'] };

/** A yard's address must come from Google, so it has a map point: "Navigate to shop" and drive time use it. */
export const PICK_YARD_ADDRESS = 'Pick the address from the list so maps can find it';
const hasPoint = (v: { latitude?: number | null; longitude?: number | null }) => v.latitude != null && v.longitude != null;

export const createYardSchema = z
  .object({ branchId, name, address, ...coordsFields })
  .refine(coordsPairRule, coordsPair)
  .refine(hasPoint, { message: PICK_YARD_ADDRESS, path: ['address'] });

/**
 * An update may keep an old yard's missing point (turning a yard off must not fail); the dialog
 * (yardFormSchema) still asks for a Google pick whenever the yard is edited.
 */
export const updateYardSchema = z
  .object({ id: z.string().uuid(), branchId, name, address, isActive: z.boolean(), ...coordsFields })
  .refine(coordsPairRule, coordsPair);

/** The add/edit dialog: the address must be picked from Google. */
export const yardFormSchema = createYardSchema;

/** No input: the options are the company's own yards. */
export const yardOptionsSchema = z.object({});

export type YardFormValues = z.input<typeof createYardSchema>;
