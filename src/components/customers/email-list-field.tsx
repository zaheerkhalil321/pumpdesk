'use client';

import { Plus, X } from 'lucide-react';

import { Input } from '@/components/ui/input';

const MAX_EMAILS = 10;

interface EmailListFieldProps {
  emails: string[];
  onChange: (emails: string[]) => void;
  /** An error for a row, by its position. */
  errors?: (string | undefined)[];
}

/** One or more email addresses. The first one is the main address. */
export function EmailListField({ emails, onChange, errors = [] }: EmailListFieldProps) {
  const rows = emails.length ? emails : [''];
  const update = (index: number, value: string) => onChange(rows.map((row, i) => (i === index ? value : row)));
  const remove = (index: number) => onChange(rows.length > 1 ? rows.filter((_, i) => i !== index) : ['']);

  return (
    <div className="space-y-1.5">
      <span className="text-xs font-semibold text-slate-700 block">Email addresses</span>
      {rows.map((email, index) => (
        <div key={index} className="space-y-1">
          <div className="flex items-center gap-2">
            <Input
              type="email"
              aria-label={index === 0 ? 'Main email address' : `Email address ${index + 1}`}
              aria-invalid={Boolean(errors[index])}
              value={email}
              onChange={(e) => update(index, e.target.value)}
              placeholder={index === 0 ? 'e.g. office@acmeconcrete.com' : 'Another email address'}
              className="h-10 text-sm font-medium text-slate-900 border-slate-200 bg-white placeholder:text-slate-400 focus-visible:border-brand rounded-lg shadow-2xs"
            />
            {rows.length > 1 && (
              <button
                type="button"
                aria-label={`Remove email address ${index + 1}`}
                onClick={() => remove(index)}
                className="h-10 w-10 shrink-0 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {errors[index] && <p className="text-[11px] text-red-500 font-medium">{errors[index]}</p>}
        </div>
      ))}
      {rows.length < MAX_EMAILS && (
        <button
          type="button"
          onClick={() => onChange([...rows, ''])}
          className="text-xs text-brand font-semibold hover:underline cursor-pointer inline-flex items-center gap-1"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add another email</span>
        </button>
      )}
    </div>
  );
}
