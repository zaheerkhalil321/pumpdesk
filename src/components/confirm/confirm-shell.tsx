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
    <main className="min-h-dvh bg-gradient-to-b from-slate-100 via-slate-50 to-white px-4 pb-10 pt-8">
      <div className="mx-auto w-full max-w-md space-y-6">
        <header className="flex justify-center">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={companyName ?? 'Company logo'} className="h-14 max-w-[220px] object-contain" />
          ) : companyName ? (
            <p className="text-xl font-extrabold uppercase tracking-wide text-slate-900">{companyName}</p>
          ) : null}
        </header>
        {children}
        <p className="text-center text-[11px] text-slate-400">
          Sent by PumpDesk for {companyName ?? 'your pumping company'}
        </p>
      </div>
    </main>
  );
}
