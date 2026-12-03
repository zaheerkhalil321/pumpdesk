import type { Metadata } from 'next';

import { ConfirmationScreen } from '@/components/confirm/confirmation-screen';
import { loadConfirmation } from '@/features/confirmations/server/public';

// The secret link is the only key here, so nothing about the order goes into the preview that message
// apps build from this page, search engines are told to stay away, and no address is passed on.
export const metadata: Metadata = {
  title: 'Confirm your concrete pour',
  description: 'Review your pour details and confirm.',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
  openGraph: { title: 'Confirm your concrete pour', description: 'Review your pour details and confirm.' },
};

export const dynamic = 'force-dynamic';

export default async function ConfirmationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await loadConfirmation(token);
  return <ConfirmationScreen token={token} initial={data} />;
}
