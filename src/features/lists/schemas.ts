import { z } from 'zod';

import { LIST_KINDS } from '@/features/lists/types';

/** Only owners and admins delete list items, the same as the database function. */
export const LIST_ITEM_DELETERS = ['owner', 'admin'] as const;

export const deleteListItemSchema = z.object({
  kind: z.enum(LIST_KINDS),
  id: z.string().uuid(),
});
