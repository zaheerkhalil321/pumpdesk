import { z } from 'zod';

import { TAG_COLORS, type CustomColor } from '@/features/tags/colors';
import { TAG_TARGETS } from '@/features/tags/types';

/** Owners and admins keep the tag list. Everyone signed in can read it. */
export const TAG_EDITORS = ['owner', 'admin'] as const;

/** The add/edit dialog's own fields. */
export const tagFormSchema = z.object({
  name: z.string().trim().min(1, 'Tag name is required').max(40, 'Keep this under 40 characters'),
  color: z.union([
    z.enum(TAG_COLORS),
    z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^#[0-9a-f]{6}$/, 'Pick a valid color')
      .transform((hex) => hex as CustomColor),
  ]),
  appliesTo: z
    .array(z.enum(TAG_TARGETS))
    .min(1, 'Pick at least one place to use this tag')
    .transform((targets) => [...new Set(targets)]),
  isActive: z.boolean(),
});

export type TagFormValues = z.input<typeof tagFormSchema>;
export type TagFormOutput = z.output<typeof tagFormSchema>;

export const createTagSchema = tagFormSchema;

export const updateTagSchema = tagFormSchema.extend({
  id: z.string().uuid(),
});
