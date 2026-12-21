'use client';

import { useState } from 'react';

import { findContactsByPhone } from '@/features/crm/server/actions';

/**
 * Asks once before adding a contact whose phone number is already saved. `mayAdd` is false the first time
 * a number turns out to be in use; pressing Add again goes ahead. Call `clear` when the number changes.
 */
export function useDuplicatePhone() {
  const [names, setNames] = useState<string[]>([]);

  const mayAdd = async (phone: string): Promise<boolean> => {
    if (names.length > 0 || !phone.trim()) return true;
    const found = await findContactsByPhone({ phone });
    // When the check itself fails, saving goes on and reports its own errors.
    if (!found.ok || found.data.length === 0) return true;
    setNames(found.data.map((c) => c.name));
    return false;
  };

  return { names, mayAdd, clear: () => setNames([]) };
}
