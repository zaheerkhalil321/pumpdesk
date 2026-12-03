'use client';

import { cn } from '@/lib/utils';

interface NoteFieldProps {
  id: string;
  label: string;
  /** Who sees it, on the right of the label. */
  audience: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

function NoteField({ id, label, audience, value, onChange, placeholder }: NoteFieldProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-1">
        <label htmlFor={id} className="text-xs font-semibold text-slate-700">
          {label}
        </label>
        <span className="text-[11px] font-medium text-brand">{audience}</span>
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={2}
        className="w-full p-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-brand placeholder:text-slate-400 resize-none leading-relaxed"
      />
    </div>
  );
}

interface OrderNotesCardProps {
  /** Shown to the operator in the app. */
  jobsiteInstructions: string;
  onJobsiteInstructionsChange: (value: string) => void;
  /** Shown to the customer. */
  customerNote: string;
  onCustomerNoteChange: (value: string) => void;
  /** Office only: never shown to the operator or the customer. */
  dispatchNote: string;
  onDispatchNoteChange: (value: string) => void;
  className?: string;
}

/** The three order notes, each labelled with who sees it. */
export function OrderNotesCard({
  jobsiteInstructions,
  onJobsiteInstructionsChange,
  customerNote,
  onCustomerNoteChange,
  dispatchNote,
  onDispatchNoteChange,
  className,
}: OrderNotesCardProps) {
  return (
    <div className={cn('p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-4', className)}>
      <h2 className="text-sm font-bold text-slate-900 tracking-tight">Order notes</h2>
      <NoteField
        id="order-jobsite-instructions"
        label="Jobsite instructions"
        audience="For the operator"
        value={jobsiteInstructions}
        onChange={onJobsiteInstructionsChange}
        placeholder="Access, setup or washout instructions"
      />
      <NoteField
        id="order-customer-note"
        label="Customer note"
        audience="Customer sees this"
        value={customerNote}
        onChange={onCustomerNoteChange}
        placeholder="Details shared with the customer"
      />
      <NoteField
        id="order-dispatch-note"
        label="Dispatch note"
        audience="Dispatch only"
        value={dispatchNote}
        onChange={onDispatchNoteChange}
        placeholder="Only your office sees this"
      />
    </div>
  );
}

interface OrderNotesViewProps {
  jobsiteInstructions: string;
  customerNote: string;
  dispatchNote: string;
}

function NoteRow({ label, audience, text }: { label: string; audience: string; text: string }) {
  return (
    <div className="py-2.5 space-y-0.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold text-slate-800">{label}</span>
        <span className="text-[11px] font-medium text-brand">{audience}</span>
      </div>
      <p className={cn('text-xs leading-relaxed', text ? 'text-slate-700 font-medium' : 'text-slate-400')}>
        {text || 'None'}
      </p>
    </div>
  );
}

/** The three order notes on the order page, read only. */
export function OrderNotesView({ jobsiteInstructions, customerNote, dispatchNote }: OrderNotesViewProps) {
  return (
    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80">
      <div className="text-xs font-bold text-slate-900 mb-0.5">Order notes</div>
      <div className="divide-y divide-slate-200/70">
        <NoteRow label="Jobsite instructions" audience="For the operator" text={jobsiteInstructions} />
        <NoteRow label="Customer note" audience="Customer sees this" text={customerNote} />
        <NoteRow label="Dispatch note" audience="Dispatch only" text={dispatchNote} />
      </div>
    </div>
  );
}
