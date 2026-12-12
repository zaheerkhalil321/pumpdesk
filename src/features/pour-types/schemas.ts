import { z } from 'zod';

/** Owners and admins keep the pour type list. Everyone signed in can read it. */
export const POUR_TYPE_EDITORS = ['owner', 'admin'] as const;

export const pourTypeNameSchema = z
  .string()
  .trim()
  .min(1, 'Pour type name is required')
  .max(60, 'Keep this under 60 characters');

/** The add/edit dialog's own fields. */
export const pourTypeFormSchema = z.object({
  name: pourTypeNameSchema,
  isActive: z.boolean(),
});

export type PourTypeFormValues = z.infer<typeof pourTypeFormSchema>;

export const createPourTypeSchema = pourTypeFormSchema;

export const updatePourTypeSchema = pourTypeFormSchema.extend({
  id: z.string().uuid(),
});

export const setPourTypeFavoriteSchema = z.object({
  id: z.string().uuid(),
  isFavorite: z.boolean(),
});
