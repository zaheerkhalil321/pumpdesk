'use client';

import { useState, type ReactNode } from 'react';
import { Loader2, Trash2, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { deleteListItem } from '@/features/lists/server/actions';
import { ordersLabel, type ListKind } from '@/features/lists/types';
import { reportAction } from '@/lib/action-feedback';
import { cn } from '@/lib/utils';

/** How long the confirm box takes to slide away; matches duration-150 below. */
const EXIT_MS = 150;

interface ListDialogFooterProps {
  kind: ListKind;
  /** "supplier", "pour type", ... for the messages. */
  label: string;
  /** The item being edited; null while adding a new one (nothing to delete). */
  item: { id: string; name: string } | null;
  /** Orders that use this item. Anything above 0 can only be turned off. */
  uses: number;
  /** Owners and admins only. */
  canDelete: boolean;
  disabled?: boolean;
  /** Runs after the item is gone: close the dialog and reload the list. */
  onDeleted: () => void;
  /** The dialog's own Cancel and Save buttons. */
  children: ReactNode;
}

/**
 * The bottom row of a Settings list's add/edit dialog. An item no order uses gets a Delete button on the left; the
 * row then turns into a red confirm box inside the same dialog, so no second popup opens on top. An item on orders
 * says so instead, and is turned off with the status switch.
 */
export function ListDialogFooter({ kind, label, item, uses, canDelete, disabled, onDeleted, children }: ListDialogFooterProps) {
  const [confirming, setConfirming] = useState(false);
  // The confirm box is sliding away after "Keep it"; it leaves the page when that animation ends.
  const [leaving, setLeaving] = useState(false);
  // The normal buttons fade back in after the box left (not on first open).
  const [cameBack, setCameBack] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const closeConfirm = () => {
    setLeaving(false);
    setConfirming(false);
    setCameBack(true);
  };

  const keepIt = () => {
    // With reduced motion there is no animation to wait for.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      closeConfirm();
      return;
    }
    // A timer, not animationend: it fires even when the browser skips the animation (background tab).
    setLeaving(true);
    window.setTimeout(closeConfirm, EXIT_MS);
  };

  const confirmDelete = async () => {
    if (!item) return;
    setIsDeleting(true);
    const result = await deleteListItem({ kind, id: item.id });
    setIsDeleting(false);
    if (!reportAction(result, { entity: label })) return;
    setConfirming(false);
    if (result.data.inUse) toast.error(`${item.name} is on an order now, so it can't be deleted. Turn it off instead.`);
    else toast.success(`Deleted ${item.name}`);
    onDeleted();
  };

  if (item && confirming) {
    return (
      <div
        role="alertdialog"
        aria-labelledby="list-delete-title"
        className={cn(
          'mt-3 rounded-xl border border-red-200 bg-red-50 p-4 space-y-3 motion-reduce:animate-none',
          leaving
            ? 'animate-out fade-out-0 slide-out-to-bottom-3 zoom-out-[0.98] duration-150 ease-in fill-mode-forwards'
            : 'animate-in fade-in-0 slide-in-from-bottom-3 zoom-in-[0.98] duration-200 ease-out',
        )}
      >
        <div className="flex gap-2.5">
          <TriangleAlert className="size-4 shrink-0 text-red-600 mt-0.5" />
          <div className="space-y-1">
            <p id="list-delete-title" className="text-sm font-semibold text-red-900">
              Delete {item.name}?
            </p>
            <p className="text-xs text-red-800">
              This {label} is not on any order, so it will be removed for good. This can&apos;t be undone.
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" autoFocus onClick={keepIt} disabled={isDeleting || leaving}>
            Keep it
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={confirmDelete}
            disabled={isDeleting || leaving}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            {isDeleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            Delete for good
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100',
        cameBack && 'animate-in fade-in-0 duration-200 motion-reduce:animate-none',
      )}
    >
      {item && canDelete && uses > 0 && (
        <p className="mr-auto basis-full sm:basis-auto text-xs text-slate-500">
          On {ordersLabel(uses)}, so it can&apos;t be deleted. Turn it off instead.
        </p>
      )}
      {item && canDelete && uses === 0 && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setCameBack(false);
            setConfirming(true);
          }}
          disabled={disabled}
          className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700"
        >
          <Trash2 className="size-4" />
          Delete
        </Button>
      )}
      {children}
    </div>
  );
}
