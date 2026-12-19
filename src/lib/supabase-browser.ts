import { createBrowserClient } from '@supabase/ssr';

import type { Database } from '@/types/database.types';

/** Browser client, for signing in and for the dashboard's live listener (live-updates.tsx). */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    // The worker keeps the live connection open while the tab is in the background, so the bell still rings.
    { realtime: { worker: true, workerUrl: '/realtime-worker.js' } },
  );
}
