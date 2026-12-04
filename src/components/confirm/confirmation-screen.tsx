'use client';

import { useState, useTransition } from 'react';
import { Check, Clock3, Hourglass, Link2Off, Loader2 } from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';

import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmShell } from '@/components/confirm/confirm-shell';
import { ContactButtons } from '@/components/confirm/contact-buttons';
import { PourDetails } from '@/components/confirm/pour-details';
import { ConfirmStatusBadge } from '@/components/confirm/status-badge';
import { answerConfirmation } from '@/features/confirmations/server/actions';
import { cn } from '@/lib/utils';
import type {
  ConfirmationActionResult,
  ConfirmationAnswer,
  ConfirmationDetails,
  ConfirmationPageState,
} from '@/features/confirmations/types';

const FAILURE_TEXT: Record<Exclude<ConfirmationActionResult, { ok: true }>['reason'], string> = {
  already_confirmed: 'Your pour is already confirmed. See you then!',
  closed: 'This order has changed. Please call us to confirm.',
  expired: 'This link has expired. Please call us.',
  invalid: 'This link is not valid. Please call us.',
  busy: 'Too many tries. Please wait a few minutes, or call us.',
  terms: 'Please accept the Terms and Conditions to confirm your order.',
  error: 'Something went wrong. Please try again, or call us.',
};

function Card({ children }: { children: React.ReactNode }) {
  return (
    <section className="space-y-6 rounded-3xl bg-white p-5 shadow-xl shadow-slate-900/5 ring-1 ring-slate-200/70 sm:p-6">
      {children}
    </section>
  );
}

/** After the customer answered: a clear thank-you, then the same details. */
function Done({ details, answer, answeredAt }: { details: ConfirmationDetails; answer: ConfirmationAnswer; answeredAt: string }) {
  const at = formatInTimeZone(answeredAt, details.timezone, "MMM d 'at' h:mm a");
  const confirmed = answer === 'confirmed';
  return (
    <Card>
      <ConfirmStatusBadge tone={confirmed ? 'confirmed' : 'inspection'} />
      <div className="flex flex-col items-center gap-3 text-center">
        <span
          className={cn(
            'flex h-16 w-16 items-center justify-center rounded-full ring-8',
            confirmed ? 'bg-emerald-500 text-white ring-emerald-50' : 'bg-amber-400 text-amber-950 ring-amber-50',
          )}
        >
          {confirmed ? <Check className="h-8 w-8" strokeWidth={3} /> : <Hourglass className="h-7 w-7" />}
        </span>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          {confirmed ? 'Your pour is confirmed' : 'Thanks, we’ll wait for your inspection'}
        </h1>
        <p className="max-w-xs text-sm text-slate-500">
          {confirmed
            ? `See you ${details.whenLabel}.`
            : 'Let us know when the inspection has passed, and we’ll confirm your pour.'}
        </p>
        <p className="text-xs text-slate-400">Answered {at}</p>
      </div>
      <PourDetails details={details} />
      <ContactButtons phone={details.companyPhone} />
    </Card>
  );
}

/** The customer's confirmation page: pour details, the terms box, and Confirm or Waiting on inspection. */
export function ConfirmationScreen({ token, initial }: { token: string; initial: ConfirmationPageState }) {
  const [page, setPage] = useState(initial);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<ConfirmationAnswer | null>(null);
  const [, startTransition] = useTransition();

  if (page.state !== 'active' && page.state !== 'answered') {
    const company = page.state === 'expired' || page.state === 'closed' ? page : null;
    return (
      <ConfirmShell companyName={company?.companyName ?? null} logoUrl={company?.logoUrl ?? null}>
        <Card>
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              {page.state === 'busy' ? <Clock3 className="h-7 w-7" /> : <Link2Off className="h-7 w-7" />}
            </span>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              {page.state === 'busy'
                ? 'Too many tries'
                : page.state === 'expired'
                  ? 'This link has expired'
                  : page.state === 'closed'
                    ? 'This link is no longer active'
                    : 'This link is not valid'}
            </h1>
            <p className="max-w-xs text-sm text-slate-500">
              {page.state === 'busy'
                ? 'Please wait a few minutes and open the link again.'
                : 'Please contact your pumping company to confirm your pour.'}
            </p>
          </div>
          <ContactButtons phone={company?.companyPhone ?? null} />
        </Card>
      </ConfirmShell>
    );
  }

  const { details } = page;

  if (page.state === 'answered') {
    return (
      <ConfirmShell companyName={details.companyName} logoUrl={details.logoUrl}>
        <Done details={details} answer={page.answer} answeredAt={page.answeredAt} />
      </ConfirmShell>
    );
  }

  const termsRequired = Boolean(details.termsUrl);
  const pending = busy !== null;

  const answer = (choice: ConfirmationAnswer) => {
    if (choice === 'confirmed' && termsRequired && !termsAccepted) {
      setMessage(FAILURE_TEXT.terms);
      return;
    }
    setBusy(choice);
    setMessage(null);
    startTransition(async () => {
      const result = await answerConfirmation({ token, answer: choice, termsAccepted, termsRequired });
      setBusy(null);
      if (result.ok) setPage({ state: 'answered', details, answer: result.answer, answeredAt: result.answeredAt });
      else setMessage(FAILURE_TEXT[result.reason]);
    });
  };

  return (
    <ConfirmShell companyName={details.companyName} logoUrl={details.logoUrl}>
      <Card>
        <ConfirmStatusBadge tone={details.confirmedByDispatch ? 'confirmed' : 'required'} />

        <div className="space-y-1.5">
          <p className="text-sm font-medium text-slate-500">Hi {details.firstName ?? 'there'},</p>
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900">
            Please confirm your concrete pour
          </h1>
          <p className="text-sm text-slate-500">with {details.companyName}</p>
        </div>

        <PourDetails details={details} />

        {details.confirmedByDispatch ? (
          <p className="rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-100">
            Your pour is already confirmed. See you then!
          </p>
        ) : (
          <div className="space-y-4">
            {termsRequired && (
              <div className="space-y-1.5">
                <label className="flex items-start gap-3 text-[15px] text-slate-700">
                  <Checkbox
                    checked={termsAccepted}
                    onCheckedChange={(next) => {
                      setTermsAccepted(next);
                      if (next) setMessage(null);
                    }}
                    aria-label="I have read and agree to the Terms and Conditions"
                    className="mt-0.5 h-5 w-5"
                  />
                  <span>
                    I have read and agree to the{' '}
                    <a
                      href={details.termsUrl ?? '#'}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900"
                    >
                      Terms and Conditions
                    </a>
                  </span>
                </label>
                {!termsAccepted && (
                  <p className="pl-8 text-xs font-medium text-red-600">
                    Please accept the Terms and Conditions above to confirm your order.
                  </p>
                )}
              </div>
            )}

            {message && (
              <p role="alert" className="rounded-2xl bg-amber-50 p-3.5 text-sm font-medium text-amber-900 ring-1 ring-inset ring-amber-100">
                {message}
              </p>
            )}

            <div className="space-y-3">
              <button
                type="button"
                disabled={pending}
                onClick={() => answer('confirmed')}
                aria-disabled={termsRequired && !termsAccepted}
                className={cn(
                  'flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-bold text-white shadow-sm transition-all',
                  'bg-slate-900 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60',
                  termsRequired && !termsAccepted && 'bg-slate-900/40 hover:bg-slate-900/40',
                )}
              >
                {busy === 'confirmed' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" strokeWidth={3} />}
                Confirm order
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => answer('inspection')}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 text-base font-bold text-amber-950 shadow-sm transition-all hover:bg-amber-300 active:scale-[0.99] disabled:opacity-60"
              >
                {busy === 'inspection' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Hourglass className="h-5 w-5" />}
                Waiting on inspection
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3 border-t border-slate-100 pt-5">
          <p className="text-center text-sm font-medium text-slate-500">Need to change something?</p>
          <ContactButtons phone={details.companyPhone} />
        </div>
      </Card>
    </ConfirmShell>
  );
}
