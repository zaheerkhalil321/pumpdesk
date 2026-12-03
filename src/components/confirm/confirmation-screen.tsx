'use client';

import { useState, useTransition } from 'react';
import { CheckCircle2, ClipboardCheck, Clock3, Link2Off } from 'lucide-react';
import { formatInTimeZone } from 'date-fns-tz';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmShell } from '@/components/confirm/confirm-shell';
import { ContactButtons } from '@/components/confirm/contact-buttons';
import { PourDetails } from '@/components/confirm/pour-details';
import { answerConfirmation } from '@/features/confirmations/server/actions';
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
  terms: 'Please agree to the terms first.',
  error: 'Something went wrong. Please try again, or call us.',
};

function Card({ children }: { children: React.ReactNode }) {
  return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">{children}</section>;
}

function Done({ details, answer, answeredAt }: { details: ConfirmationDetails; answer: ConfirmationAnswer; answeredAt: string }) {
  const at = formatInTimeZone(answeredAt, details.timezone, "MMM d 'at' h:mm a");
  return (
    <Card>
      <div className="flex flex-col items-center gap-2 text-center">
        {answer === 'confirmed' ? (
          <CheckCircle2 className="h-12 w-12 text-emerald-600" />
        ) : (
          <ClipboardCheck className="h-12 w-12 text-amber-600" />
        )}
        <h1 className="text-xl font-bold text-slate-900">
          {answer === 'confirmed' ? 'Your pour is confirmed' : 'Thanks, we’ll wait for your inspection'}
        </h1>
        <p className="text-sm text-slate-500">
          {answer === 'confirmed'
            ? `See you ${details.dayLabel} at ${details.pourTime}.`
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
  const [pending, startTransition] = useTransition();

  if (page.state !== 'active' && page.state !== 'answered') {
    const company = page.state === 'expired' || page.state === 'closed' ? page : null;
    return (
      <ConfirmShell companyName={company?.companyName ?? null} logoUrl={company?.logoUrl ?? null}>
        <Card>
          <div className="flex flex-col items-center gap-2 text-center">
            {page.state === 'busy' ? (
              <Clock3 className="h-10 w-10 text-slate-400" />
            ) : (
              <Link2Off className="h-10 w-10 text-slate-400" />
            )}
            <h1 className="text-lg font-bold text-slate-900">
              {page.state === 'busy'
                ? 'Too many tries'
                : page.state === 'expired'
                  ? 'This link has expired'
                  : page.state === 'closed'
                    ? 'This link is no longer active'
                    : 'This link is not valid'}
            </h1>
            <p className="text-sm text-slate-500">
              {page.state === 'busy'
                ? 'Please wait a few minutes and open the link again.'
                : 'Please call your pumping company to confirm your pour.'}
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

  const answer = (choice: ConfirmationAnswer) =>
    startTransition(async () => {
      setMessage(null);
      const result = await answerConfirmation({ token, answer: choice, termsAccepted, termsRequired });
      if (result.ok) {
        setPage({ state: 'answered', details, answer: result.answer, answeredAt: result.answeredAt });
      } else {
        setMessage(FAILURE_TEXT[result.reason]);
      }
    });

  return (
    <ConfirmShell companyName={details.companyName} logoUrl={details.logoUrl}>
      <Card>
        <div className="space-y-1">
          <p className="text-sm text-slate-500">Hi {details.firstName ?? 'there'},</p>
          <h1 className="text-xl font-bold leading-snug text-slate-900">
            Please confirm your concrete pour with {details.companyName}
          </h1>
        </div>

        <PourDetails details={details} />

        {details.confirmedByDispatch ? (
          <p className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
            Your pour is already confirmed. See you then!
          </p>
        ) : (
          <div className="space-y-3">
            {termsRequired && (
              <label className="flex items-start gap-2.5 text-sm text-slate-700">
                <Checkbox
                  checked={termsAccepted}
                  onCheckedChange={setTermsAccepted}
                  aria-label="I agree to the terms and conditions"
                  className="mt-0.5"
                />
                <span>
                  I agree to the{' '}
                  <a
                    href={details.termsUrl ?? '#'}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-semibold text-brand underline"
                  >
                    Terms &amp; Conditions
                  </a>
                </span>
              </label>
            )}

            {message && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{message}</p>}

            <Button
              type="button"
              variant="brand"
              disabled={pending || (termsRequired && !termsAccepted)}
              onClick={() => answer('confirmed')}
              className="h-12 w-full rounded-xl text-base font-semibold"
            >
              {pending ? 'Saving...' : 'Confirm pour'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => answer('inspection')}
              className="h-12 w-full rounded-xl text-base font-semibold"
            >
              Waiting on inspection
            </Button>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-center text-xs text-slate-500">Need to change something?</p>
          <ContactButtons phone={details.companyPhone} />
        </div>
      </Card>
    </ConfirmShell>
  );
}
