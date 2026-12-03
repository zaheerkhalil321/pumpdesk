import type { ReactNode } from 'react';

/** The page frame: the company's logo or name on top, then one card. Made for a phone first. */
export function ConfirmShell({
  companyName,
  logoUrl,
  children,
}: {
  companyName: string | null;
  logoUrl: string | null;
  children: ReactNode;
}) {
  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-md space-y-4">
        <header className="flex items-center justify-center gap-3 py-2">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={companyName ?? 'Company logo'} className="h-12 max-w-[200px] object-contain" />
          ) : companyName ? (
            <p className="text-lg font-bold tracking-tight text-slate-900">{companyName}</p>
          ) : null}
        </header>
        {children}
        <p className="text-center text-[11px] text-slate-400">Sent by PumpDesk for {companyName ?? 'your pumping company'}</p>
      </div>
    </main>
  );
}
