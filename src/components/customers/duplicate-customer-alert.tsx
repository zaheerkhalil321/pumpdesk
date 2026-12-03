'use client';

import Link from 'next/link';
import { TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface DuplicateCustomerAlertProps {
  existing: { id: string; name: string };
  /** Saves the new customer anyway. */
  onCreateAnyway: () => void;
  /** Picks the customer that already exists instead of leaving the page (used inside the order form). */
  onUseExisting?: () => void;
  /** Renaming an existing customer: the choice is to keep the new name, not to create one. */
  isRename?: boolean;
  disabled?: boolean;
}

/** "This customer name is already being used": open that customer, or create a new one anyway. */
export function DuplicateCustomerAlert({ existing, onCreateAnyway, onUseExisting, isRename, disabled }: DuplicateCustomerAlertProps) {
  return (
    <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2.5">
      <div className="flex items-start gap-2 text-xs text-amber-900">
        <TriangleAlert className="h-4 w-4 shrink-0 text-amber-600 mt-px" />
        <p>
          <span className="font-semibold">&ldquo;{existing.name}&rdquo; is already a customer.</span> Do you want to{' '}
          {onUseExisting ? 'use' : 'view'} that customer, or {isRename ? 'keep this name anyway' : 'create a new one'}?
        </p>
      </div>
      <div className="flex items-center justify-end gap-2">
        {onUseExisting ? (
          <Button
            type="button"
            variant="outline"
            onClick={onUseExisting}
            disabled={disabled}
            className="h-8 px-3 text-xs font-semibold border-amber-300 bg-white text-amber-900 hover:bg-amber-100 cursor-pointer"
          >
            Use this customer
          </Button>
        ) : (
          <Link
            href={`/customers/${existing.id}`}
            className="inline-flex h-8 items-center rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            View customer
          </Link>
        )}
        <Button
          type="button"
          onClick={onCreateAnyway}
          disabled={disabled}
          className="h-8 px-3 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
        >
          {isRename ? 'Keep this name' : 'Create a new one'}
        </Button>
      </div>
    </div>
  );
}
