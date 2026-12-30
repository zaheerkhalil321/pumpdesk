'use client';

import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/** How long a page nobody is looking at stays in the browser's memory. */
const KEEP_MS = 30 * 60_000;

/**
 * What pages already showed, kept in this tab's memory so coming back shows it at once. Nothing is written to the
 * computer, and signing out loads a new page, which clears it.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { gcTime: KEEP_MS } } }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
