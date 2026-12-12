import { z } from 'zod';

/** Owners and admins keep the inventory list. Everyone signed in can read it. */
export const INVENTORY_EDITORS = ['owner', 'admin'] as const;

export const quantityKindSchema = z.enum(['length', 'count']);

export const inventoryNameSchema = z
  .string()
  .trim()
  .min(1, 'Item name is required')
  .max(60, 'Keep this under 60 characters');

export const createInventoryItemSchema = z.object({
  name: inventoryNameSchema,
  quantityKind: quantityKindSchema,
});

export const updateInventoryItemSchema = z.object({
  id: z.string().uuid(),
  name: inventoryNameSchema,
  quantityKind: quantityKindSchema,
  isActive: z.boolean(),
});

/** The add/edit dialog's own fields. */
export const inventoryFormSchema = z.object({
  name: inventoryNameSchema,
  quantityKind: quantityKindSchema,
  isActive: z.boolean(),
});

export type InventoryFormValues = z.infer<typeof inventoryFormSchema>;
