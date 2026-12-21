'use client';

import { PumpForm } from '@/components/pumps/pump-form';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { BranchOption, OperatorItem, PumpItem } from '@/features/fleet/types';

interface AddPumpModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pumps: PumpItem[];
  operators: OperatorItem[];
  branchOptions: BranchOption[];
}

export function AddPumpModal({ open, onOpenChange, pumps, operators, branchOptions }: AddPumpModalProps) {
  const close = () => onOpenChange(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent fullScreenOnMobile className="sm:max-w-md p-6 rounded-2xl border-slate-200">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-lg font-bold text-slate-900">Add New Pump Rig</DialogTitle>
          <p className="text-xs text-slate-500">
            Enter equipment specifications, boom length, and default operator assignment.
          </p>
        </DialogHeader>
        <PumpForm pump={null} pumps={pumps} operators={operators} branchOptions={branchOptions} onSaved={close} onCancel={close} />
      </DialogContent>
    </Dialog>
  );
}
