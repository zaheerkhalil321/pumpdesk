'use client';

import { useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { deleteBranch } from '@/features/branches/server/actions';
import type { BranchItem } from '@/features/branches/types';
import { reportAction } from '@/lib/action-feedback';

interface DeleteBranchDialogProps {
  /** The branch to delete, or null when the dialog is closed. */
  branch: BranchItem | null;
  yardCount: number;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

/** Delete branch (owners and admins). Blocked while active pumps still work out of it. */
export function DeleteBranchDialog({ branch, yardCount, onOpenChange, onDeleted }: DeleteBranchDialogProps) {
  const [isDeleting, startDeleting] = useTransition();
  const hasPumps = (branch?.pumpCount ?? 0) > 0;

  const handleDelete = () =>
    startDeleting(async () => {
      if (!branch) return;
      const result = await deleteBranch({ id: branch.id });
      if (!reportAction(result, { entity: 'branch', refresh: onDeleted })) return;
      toast.success('Branch deleted', { description: branch.name });
      onOpenChange(false);
      onDeleted();
    });

  return (
    <Dialog open={branch !== null} onOpenChange={(next) => !isDeleting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[430px] p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl space-y-4">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-900 tracking-tight inline-flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-red-600" />
            Delete {branch?.name}?
          </DialogTitle>
        </DialogHeader>
        {hasPumps ? (
          <p className="text-sm text-slate-600">
            {branch?.pumpCount} active {branch?.pumpCount === 1 ? 'pump works' : 'pumps work'} out of this branch. Move{' '}
            {branch?.pumpCount === 1 ? 'it' : 'them'} to another branch on the Pumps page first, or mark this branch
            inactive instead.
          </p>
        ) : (
          <p className="text-sm text-slate-600">
            The branch will be removed from PumpDesk.
            {yardCount > 0 &&
              ` Its ${yardCount === 1 ? 'yard' : `${yardCount} yards`} will be marked inactive, and drive time for those operators will start from the main branch.`}{' '}
            Old orders keep their history. This can&apos;t be undone here.
          </p>
        )}
        <div className="pt-1 flex items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-9 px-4 text-xs font-semibold cursor-pointer"
          >
            {hasPumps ? 'Close' : 'Keep branch'}
          </Button>
          {!hasPumps && (
            <Button
              type="button"
              disabled={isDeleting}
              onClick={handleDelete}
              className="h-9 px-4 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
            >
              {isDeleting ? 'Deleting...' : 'Delete branch'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
