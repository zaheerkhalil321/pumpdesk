'use client';

import { PageError } from '@/components/layout/page-error';

import './globals.css';

/** The last resort: the root layout itself failed, so this brings its own page. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <PageError error={error} retry={retry} fullScreen />
      </body>
    </html>
  );
}
