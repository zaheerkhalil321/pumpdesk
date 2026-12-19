'use client';

import { PageError } from '@/components/layout/page-error';

/** Anything that failed outside a dashboard page: the frame itself, sign-in or a customer's link. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return <PageError error={error} retry={retry} fullScreen />;
}
