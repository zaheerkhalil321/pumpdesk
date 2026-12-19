'use client';

import { Trash2, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface PriceDeleteConfirmProps {
  name: string;
  kind: 'service' | 'charge';
  onKeep: () => void;
  onDelete: () => void;
}

/**
 * The red "Delete ...?" box that takes the place of the buttons in the Manage service and Manage charge
 * popups, so no second popup opens on top. Same look as the delete box in the Settings lists.
 */
export function PriceDeleteConfirm({ name, kind, onKeep, onDelete }: PriceDeleteConfirmProps) {
  return (
    <div
      role="alertdialog"
      aria-labelledby="price-delete-title"
      className="mt-3 space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 animate-in fade-in-0 slide-in-from-bottom-3 zoom-in-[0.98] duration-200 ease-out motion-reduce:animate-none"
    >
      <div className="flex gap-2.5">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
        <div className="space-y-1">
          <p id="price-delete-title" className="text-sm font-semibold text-red-900">
            Delete {name}?
          </p>
          <p className="text-xs text-red-800">This {kind} will be removed from your price list. This can&apos;t be undone.</p>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" autoFocus onClick={onKeep}>
          Keep it
        </Button>
        <Button type="button" size="sm" onClick={onDelete} className="bg-red-600 text-white hover:bg-red-700">
          <Trash2 className="size-4" />
          Delete for good
        </Button>
      </div>
    </div>
  );
}
