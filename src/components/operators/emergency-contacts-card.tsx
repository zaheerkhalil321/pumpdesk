'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Pencil, Phone, Plus, Star, Trash2, UserCheck } from 'lucide-react';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { EmergencyContactDialog } from '@/components/operators/emergency-contact-dialog';
import { deleteEmergencyContact, makePrimaryEmergencyContact } from '@/features/fleet/server/actions';
import { MAX_EMERGENCY_CONTACTS } from '@/features/fleet/schemas';
import type { OperatorEmergencyContact } from '@/features/fleet/types';
import { reportAction } from '@/lib/action-feedback';
import { toE164 } from '@/lib/phone';

interface EmergencyContactsCardProps {
  operatorId: string;
  operatorName: string;
  contacts: OperatorEmergencyContact[];
  /** Owners, admins and dispatchers. */
  canEdit: boolean;
}

const iconButton =
  'h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default';

/** The people to call if something happens to an operator on a job. The first one is the primary. */
export function EmergencyContactsCard({ operatorId, operatorName, contacts, canEdit }: EmergencyContactsCardProps) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<OperatorEmergencyContact | null>(null);
  const [removing, setRemoving] = useState<OperatorEmergencyContact | null>(null);
  const [isPending, startTransition] = useTransition();

  const refresh = () => router.refresh();
  const canAdd = canEdit && contacts.length < MAX_EMERGENCY_CONTACTS;

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (contact: OperatorEmergencyContact) => {
    setEditing(contact);
    setDialogOpen(true);
  };

  const makePrimary = (contact: OperatorEmergencyContact) => {
    startTransition(async () => {
      const result = await makePrimaryEmergencyContact({ id: contact.id });
      if (!reportAction(result, { entity: 'emergency contact', refresh })) return;
      toast.success(`${contact.name} is now the primary contact`);
      refresh();
    });
  };

  const confirmRemove = () => {
    if (!removing) return;
    const contact = removing;
    startTransition(async () => {
      const result = await deleteEmergencyContact({ id: contact.id });
      if (!reportAction(result, { entity: 'emergency contact', refresh })) return;
      setRemoving(null);
      toast.success('Emergency contact removed', { description: contact.name });
      refresh();
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">Emergency contacts</h2>
          {contacts.length > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {contacts.length}
            </span>
          )}
        </div>
        {canAdd ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openAdd}
            className="h-8 px-3 text-xs font-semibold text-slate-700 border-slate-200 bg-white hover:bg-brand-light hover:text-brand hover:border-brand/30 cursor-pointer shadow-2xs gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </Button>
        ) : (
          <UserCheck className="h-4 w-4 text-slate-400" />
        )}
      </div>

      {contacts.length > 0 ? (
        <ul className="divide-y divide-slate-100">
          {contacts.map((contact, index) => {
            const dialable = toE164(contact.phone);
            return (
              <li key={contact.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-bold text-slate-900 truncate">{contact.name}</span>
                    {index === 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                        Primary
                      </span>
                    )}
                    {contact.relationship && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/60">
                        {contact.relationship}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-xs sm:text-sm">
                    {dialable ? (
                      <a
                        href={`tel:${dialable}`}
                        className="font-mono text-slate-900 hover:text-brand hover:underline font-medium inline-flex items-center gap-1.5"
                        title={`Call ${contact.name}`}
                      >
                        <Phone className="h-3.5 w-3.5 text-brand" />
                        <span>{contact.phone}</span>
                      </a>
                    ) : (
                      <span className="font-mono text-slate-900 font-medium">{contact.phone}</span>
                    )}
                    <CopyButton value={contact.phone} label={`${contact.name}'s phone`} />
                  </div>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    {index > 0 && (
                      <button
                        type="button"
                        onClick={() => makePrimary(contact)}
                        disabled={isPending}
                        className={iconButton}
                        aria-label={`Make ${contact.name} the primary contact`}
                        title="Make primary"
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(contact)}
                      disabled={isPending}
                      className={iconButton}
                      aria-label={`Edit ${contact.name}`}
                      title="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemoving(contact)}
                      disabled={isPending}
                      className={`${iconButton} hover:text-red-600 hover:bg-red-50`}
                      aria-label={`Remove ${contact.name}`}
                      title="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="py-6 text-center text-xs text-slate-500 space-y-3">
          <p>No emergency contacts on file.</p>
          {canAdd && (
            <Button
              type="button"
              variant="brand"
              size="sm"
              onClick={openAdd}
              className="h-8 px-3.5 text-xs font-semibold gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add emergency contact</span>
            </Button>
          )}
        </div>
      )}

      <EmergencyContactDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        operatorId={operatorId}
        operatorName={operatorName}
        contact={editing}
        onSaved={refresh}
      />

      <AlertDialog open={removing !== null} onOpenChange={(next) => !isPending && !next && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They will no longer be listed as an emergency contact for {operatorName}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmRemove} disabled={isPending}>
              {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
