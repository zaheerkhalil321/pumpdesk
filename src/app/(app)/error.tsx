'use client';

import { PageError } from '@/components/layout/page-error';

/** A dashboard page that failed: the menu stays, so the dispatcher can go elsewhere. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <PageError error={error} retry={retry} />;
}
