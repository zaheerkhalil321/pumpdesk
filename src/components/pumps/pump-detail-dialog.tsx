'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  ModalCloseButton,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/app-select';
import { formatDateOnly } from '@/features/fleet/mappers';
import {
  Truck,
  User,
  Calendar,
  Wrench,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Pencil,
  Trash2,
  FileText,
  UserPlus,
} from 'lucide-react';
import {
  getPumpDisplayName,
  formatHourlyRate,
  formatMinHours,
} from '@/features/fleet/format';
import type { BranchOption, OperatorItem, PumpItem } from '@/features/fleet/types';
import { assignPumpOperator, deletePump, setPumpBranch } from '@/features/fleet/server/actions';
import { PumpForm } from '@/components/pumps/pump-form';
import { PumpBranchPicker } from '@/components/pumps/pump-branch-picker';
import { reportAction } from '@/lib/action-feedback';
import { AddOperatorModal } from '@/components/operators/add-operator-modal';
import { EditOperatorModal } from '@/components/operators/edit-operator-modal';
import { toast } from 'sonner';
import { CopyButton } from '@/components/ui/copy-button';

interface PumpDetailDialogProps {
  pump: PumpItem | null;
  pumps: PumpItem[];
  operators: OperatorItem[];
  branchOptions: BranchOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inspectionMode?: boolean;
}

export function PumpDetailDialog({
  pump,
  pumps,
  operators,
  branchOptions,
  open,
  onOpenChange,
  inspectionMode = false,
}: PumpDetailDialogProps) {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  const refresh = () => router.refresh();

  const currentPump = pump;

  const [activeTab, setActiveTab] = useState<'specs' | 'documents'>('specs');
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  // Reset edit mode and child dialog states whenever dialog closes or active pump changes
  const [prevPumpId, setPrevPumpId] = useState(pump?.id);
  const [prevOpen, setPrevOpen] = useState(open);

  if (pump?.id !== prevPumpId || open !== prevOpen) {
    setPrevPumpId(pump?.id);
    setPrevOpen(open);
    if (!open || pump?.id !== prevPumpId) {
      setIsEditing(false);
      setIsDeleteDialogOpen(false);
      setActiveTab('specs');
    }
  }

  const handleClose = () => {
    setIsEditing(false);
    setIsDeleteDialogOpen(false);
    onOpenChange(false);
  };

  // Operator Modals
  const [isAddOperatorOpen, setIsAddOperatorOpen] = useState(false);
  const [editingOperator, setEditingOperator] = useState<OperatorItem | null>(null);

  // The quick branch editor's value while its save is on the way, so the row updates at once.
  const [branchDraft, setBranchDraft] = useState<{ pumpId: string; branchId: string | null } | null>(null);
  const handleDeleteEquipment = () => {
    if (!currentPump) return;
    const unit = currentPump.unitNumber;
    setIsSaving(true);
    deletePump({ id: currentPump.id })
      .then((result) => {
        if (!reportAction(result, { entity: 'pump', refresh })) return;
        setIsDeleteDialogOpen(false);
        onOpenChange(false);
        toast.success('Pump deleted', {
          description: `Unit ${unit} was removed from the active fleet.`,
        });
      })
      .finally(() => setIsSaving(false));
  };

  // Direct operator assignment in view mode
  const handleAssignOperator = (operatorIdToAssign: string) => {
    if (!currentPump) return;
    const operatorId = operatorIdToAssign === 'none' ? null : operatorIdToAssign;
    assignPumpOperator({ id: currentPump.id, operatorId }).then((result) => {
      if (!reportAction(result, { entity: 'pump', refresh })) return;
      const op = operators.find((o) => o.id === operatorId);
      if (op) {
        toast.success('Operator assigned', {
          description: `${op.name} is now the primary operator for unit ${currentPump.unitNumber}.`,
        });
      } else {
        toast.info('Operator unassigned from pump');
      }
    });
  };

  // Quick branch edit in view mode: saves as soon as a branch is picked.
  const handleBranchChange = (branchId: string | null) => {
    if (!currentPump || branchId === currentPump.branchId) return;
    const pumpId = currentPump.id;
    setBranchDraft({ pumpId, branchId });
    setPumpBranch({ id: pumpId, branchId }).then((result) => {
      if (!reportAction(result, { entity: 'pump', refresh })) {
        setBranchDraft(null);
        return;
      }
      const name = branchOptions.find((b) => b.value === branchId)?.label;
      toast.success('Branch updated', {
        description: name ? `Unit ${currentPump.unitNumber} now shows on the ${name} board.` : `Unit ${currentPump.unitNumber} has no branch now.`,
      });
    });
  };

  // Open Edit Operator modal for current operator
  const handleEditCurrentOperator = () => {
    if (!currentPump) return;
    const op = operators.find((o) => o.id === currentPump.defaultOperator?.id);
    if (op) setEditingOperator(op);
  };

  if (!currentPump) return null;

  const currentOpInRoster = operators.find((o) => o.id === currentPump.defaultOperator?.id);
  const isUnassigned =
    !currentPump.defaultOperator ||
    currentPump.defaultOperator.id === 'unassigned' ||
    currentPump.defaultOperator.name === 'Unassigned' ||
    currentPump.defaultOperator.name === 'None';

  const operatorSelectOptions = [
    { value: 'none', label: 'None (Unassigned)' },
    ...operators.map((op) => ({
      value: op.id,
      label: `${op.name} (${op.role})`,
    })),
  ];

  const currentBranch = branchOptions.find((b) => b.value === currentPump.branchId);
  const branchName = currentBranch?.label ?? '';
  const draft = branchDraft?.pumpId === currentPump.id ? branchDraft : null;
  const shownBranchId = draft ? draft.branchId : currentPump.branchId;
  const pickerBranches = branchOptions.filter((b) => !b.inactive || b.value === shownBranchId);
  const shownBranchName = shownBranchId ? branchOptions.find((b) => b.value === shownBranchId)?.label || 'Not set' : 'Not set';

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(val) => {
          if (!val) {
            handleClose();
          } else {
            onOpenChange(true);
          }
        }}
      >
        <DialogContent
          fullScreenOnMobile
          showCloseButton={false}
          className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-xl max-h-[90vh] overflow-y-auto p-0 gap-0 max-sm:gap-0 rounded-2xl border-slate-200"
        >
          {/* Header */}
          <div className="p-4 sm:p-6 bg-slate-50/70 border-b border-slate-100 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-white border border-slate-200 shadow-2xs flex items-center justify-center text-brand shrink-0 mt-0.5">
                <Truck className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <DialogTitle className="text-base sm:text-xl font-bold text-slate-900 truncate">
                    {getPumpDisplayName(currentPump)}
                  </DialogTitle>
                  <span className="text-[11px] sm:text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700">
                    {currentPump.typeLabel}
                  </span>

                  {/* Status Badge */}
                  {currentPump.todayStatus?.type === 'booked' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200/70 shadow-2xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-teal-600" />
                      <span>{currentPump.todayStatus?.label || 'Booked'}</span>
                    </span>
                  ) : currentPump.todayStatus?.type === 'available' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/70 shadow-2xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      <span>{currentPump.todayStatus?.label || 'Available'}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80 shadow-2xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                      <span>{currentPump.todayStatus?.label || 'Maintenance'}</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {[currentPump.year, currentPump.make, currentPump.model].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>

            {/* Header Action Buttons: Prominent Circle Close Cross on top, Edit Rig button directly under it */}
            <div className="flex flex-col items-end gap-2 shrink-0 self-start">
              <ModalCloseButton
                onClick={handleClose}
                aria-label="Close dialog"
              />
              {!isEditing ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditing(true)}
                  className="h-7.5 px-2.5 text-xs font-semibold gap-1 text-slate-700 border-slate-200 hover:border-brand/40 hover:text-brand bg-white shrink-0 cursor-pointer shadow-2xs whitespace-nowrap active:scale-95 transition-all"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit Rig</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsEditing(false)}
                  className="h-7 px-2 text-xs font-medium text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200/80 shrink-0 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
                >
                  <span>Cancel</span>
                </Button>
              )}
            </div>
          </div>

          {/* Navigation Tabs (Specifications vs Documents) */}
          {!isEditing && (
            <div className="flex items-center border-b border-slate-100 px-4 sm:px-6 bg-white gap-3 sm:gap-4 pt-2 overflow-x-auto scrollbar-none">
              <button
                type="button"
                onClick={() => setActiveTab('specs')}
                className={`pb-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'specs'
                    ? 'border-brand text-brand'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Truck className="h-3.5 w-3.5" />
                <span>Rig Specifications</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('documents')}
                className={`pb-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  activeTab === 'documents'
                    ? 'border-brand text-brand'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Documents &amp; Records</span>
              </button>
            </div>
          )}

          {/* Body Content */}
          <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 text-xs sm:text-sm">
            {isEditing ? (
              <PumpForm
                pump={currentPump}
                pumps={pumps}
                operators={operators}
                branchOptions={branchOptions}
                onSaved={() => setIsEditing(false)}
                onCancel={() => setIsEditing(false)}
                onEditOperator={setEditingOperator}
              />
            ) : activeTab === 'specs' ? (
              /* ── SPECIFICATIONS TAB ── */
              <div className="space-y-5">
                {/* Inspection Alert if in Inspection Mode */}
                {inspectionMode && (
                  <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-200/90 flex items-start gap-3 shadow-2xs">
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h5 className="font-bold text-amber-950 text-xs sm:text-sm">
                        Inspection Due Soon &bull; Action Required
                      </h5>
                      <p className="text-xs text-amber-900/90 mt-1 leading-relaxed">
                        <strong>{currentPump.unitNumber}</strong> is scheduled for mandatory DOT inspection on{' '}
                        <strong>{currentPump.nextInspection?.date || 'Upcoming'}</strong>. Ensure the rig is available{branchName && !currentBranch?.inactive ? ` at ${branchName}` : ''}.
                      </p>
                    </div>
                  </div>
                )}

                {/* Maintenance Notice if in Maintenance */}
                {currentPump.inMaintenance && (
                  <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200/90 flex items-start gap-2.5 text-xs text-amber-950">
                    <Wrench className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-amber-900">In Maintenance</p>
                      <p className="text-amber-800/90 mt-0.5">
                        {currentPump.maintenanceNote || 'Currently flagged for scheduled maintenance service.'}
                      </p>
                      {currentPump.availableAgainOn && (
                        <p className="text-amber-800/90 mt-0.5">
                          Available again on {formatDateOnly(currentPump.availableAgainOn)}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Section 1: Specifications */}
                <div className="rounded-xl border border-slate-200/80 p-3.5 sm:p-4 bg-white shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 flex items-center gap-2 text-xs">
                      <Truck className="h-3.5 w-3.5 text-brand" />
                      <span>Rig Specifications</span>
                    </h4>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsEditing(true)}
                      className="h-7 px-2 text-xs text-brand hover:text-brand hover:bg-brand-light gap-1 font-semibold cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Boom Size (Meters)</span>
                      <span className="font-semibold text-slate-800">
                        {currentPump.boomSize ? `${currentPump.boomSize}M` : 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Horizontal Reach (Feet)</span>
                      <span className="font-semibold text-slate-800">
                        {currentPump.horizontalReach ? `${currentPump.horizontalReach} ft` : currentPump.boomLength}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Hourly Billing Rate</span>
                      <span className="font-semibold text-slate-800 font-mono">
                        {formatHourlyRate(currentPump.hourlyRate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Minimum Callout</span>
                      <span className="font-semibold text-slate-800">{formatMinHours(currentPump.minHours)}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-slate-400 block text-[11px]">Branch</span>
                      <PumpBranchPicker
                        branches={pickerBranches}
                        branchId={shownBranchId}
                        onChange={handleBranchChange}
                        triggerClassName="group -mx-1.5 flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-left transition-colors hover:bg-slate-100"
                      >
                        <span className="min-w-0 truncate font-semibold text-slate-800">{shownBranchName}</span>
                        <Pencil className="h-3 w-3 shrink-0 text-slate-300 group-hover:text-slate-500" />
                      </PumpBranchPicker>
                    </div>
                  </div>
                </div>

                {/* Section 2: Assigned Operator (Fully Functionally Complete) */}
                <div className="rounded-xl border border-slate-200/80 p-3.5 sm:p-4 bg-white shadow-2xs space-y-3 sm:space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-900 flex items-center gap-2 text-xs">
                      <User className="h-3.5 w-3.5 text-brand" />
                      <span>Default Operator Assignment</span>
                    </h4>

                    {/* Operator Action Buttons */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {!isUnassigned && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleEditCurrentOperator}
                          className="h-7 px-2 text-xs text-slate-700 hover:text-brand hover:bg-brand-light gap-1 font-semibold cursor-pointer"
                        >
                          <Pencil className="h-3 w-3 text-slate-500" />
                          <span>Edit operator</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsAddOperatorOpen(true)}
                        className="h-7 px-2 text-xs text-brand hover:text-brand hover:bg-brand-light gap-1 font-semibold cursor-pointer"
                      >
                        <UserPlus className="h-3 w-3" />
                        <span>+ New operator</span>
                      </Button>
                    </div>
                  </div>

                  {!isUnassigned ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-slate-50/70 border border-slate-100">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-full bg-brand-light text-brand flex items-center justify-center font-bold text-xs border border-brand/20 shrink-0">
                          {currentPump.defaultOperator?.name?.charAt(0) || 'O'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-900 text-sm truncate">
                              {currentPump.defaultOperator?.name}
                            </span>
                            {currentOpInRoster && (
                              <Link
                                href={`/operators/${currentOpInRoster.id}`}
                                className="text-slate-400 hover:text-brand p-0.5"
                                title="Open full operator dossier"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                            <span className="truncate">
                              {currentPump.defaultOperator?.role || 'Operator'}
                              {currentOpInRoster?.phone && <> &bull; {currentOpInRoster.phone}</>}
                            </span>
                            <CopyButton value={currentOpInRoster?.phone ?? ''} label="Phone" />
                          </div>
                        </div>
                      </div>

                      {/* Quick Reassign Dropdown */}
                      <div className="w-full sm:w-36 shrink-0">
                        <AppSelect
                          value={currentPump.defaultOperator?.id || 'none'}
                          onChange={handleAssignOperator}
                          options={operatorSelectOptions}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-lg bg-amber-50/50 border border-amber-200/60 text-xs">
                      <div className="flex items-center gap-2 text-amber-900">
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                        <span>No default operator assigned to this rig.</span>
                      </div>
                      <div className="w-full sm:w-40 shrink-0">
                        <AppSelect
                          value="none"
                          onChange={handleAssignOperator}
                          options={operatorSelectOptions}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 3: Inspections */}
                <div
                  className={`rounded-xl border p-4 bg-white shadow-2xs space-y-3 transition-all ${
                    inspectionMode
                      ? 'border-2 border-amber-400 bg-amber-50/20'
                      : 'border-slate-200/80'
                  }`}
                >
                  <h4 className="font-bold text-slate-900 flex items-center gap-2 text-xs">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Compliance &amp; Next Inspection</span>
                  </h4>
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Scheduled Date</span>
                      <span className="font-semibold text-slate-800">
                        {currentPump.nextInspection?.date || 'Not set'}
                      </span>
                    </div>
                    {currentPump.nextInspection?.dueSoon ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        <AlertTriangle className="h-3 w-3 text-amber-600" />
                        <span>Due soon</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/60">
                        <ShieldCheck className="h-3 w-3 text-emerald-600" />
                        <span>Compliant</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* ── DOCUMENTS & RECORDS TAB (not saved in V1) ── */
              <div className="space-y-4">
                <div>
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm">Equipment documents</h4>
                  <p className="text-[11px] text-slate-500">
                    DOT inspection certs, boom structural reports, and registration.
                  </p>
                </div>
                <div className="p-8 text-center bg-slate-50/50 rounded-xl border border-dashed border-slate-200 space-y-2">
                  <FileText className="h-8 w-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">No documents on file for this rig</p>
                  <p className="text-[11px] text-slate-500">
                    Document uploads are coming in a later release.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsDeleteDialogOpen(true)}
                className="h-8 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete pump</span>
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/schedule"
                className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1 mr-1 sm:mr-2"
              >
                <Calendar className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">Dispatch schedule</span>
              </Link>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="h-8 px-3 text-xs font-semibold cursor-pointer"
              >
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Equipment Confirmation Dialog (soft delete: the record is kept) */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md p-6 rounded-2xl bg-white border border-slate-200 shadow-2xl">
          <DialogHeader>
            <div className="h-10 w-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-2">
              <Trash2 className="h-5 w-5" />
            </div>
            <DialogTitle className="text-base sm:text-lg font-bold text-slate-900">
              Delete unit {currentPump.unitNumber}?
            </DialogTitle>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              <strong>
                {currentPump.unitNumber} ({currentPump.make} {currentPump.model})
              </strong>{' '}
              will be removed from the active fleet. Its history is kept.
            </p>
          </DialogHeader>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsDeleteDialogOpen(false)}
              className="h-9 px-4 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isSaving}
              onClick={handleDeleteEquipment}
              className="h-9 px-4 text-xs font-semibold cursor-pointer bg-rose-600 hover:bg-rose-700 text-white"
            >
              {isSaving ? 'Deleting...' : 'Delete pump'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Nested Add Operator Modal */}
      <AddOperatorModal
        open={isAddOperatorOpen}
        onOpenChange={setIsAddOperatorOpen}
        pumps={pumps}
        branchOptions={branchOptions}
        initialPumpId={currentPump.id}
      />

      {/* Nested Edit Operator Modal */}
      <EditOperatorModal
        operator={editingOperator}
        open={!!editingOperator}
        onOpenChange={(val) => {
          if (!val) setEditingOperator(null);
        }}
        pumps={pumps}
        branchOptions={branchOptions}
      />
    </>
  );
}
