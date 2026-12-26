import type { ReactNode } from 'react';

/** The small box before the name in a table row: a person's or company's initials, or an icon. */
export function RowBadge({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="flex size-8.5 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-100 text-xs font-bold text-slate-700 transition-colors group-hover:border-brand/40 group-hover:bg-brand-light/50 group-hover:text-brand"
    >
      {children}
    </span>
  );
}
