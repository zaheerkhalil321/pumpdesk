'use client';

import React, { useEffect } from 'react';
import { ExternalLink, Smartphone } from 'lucide-react';
import { PumpDeskLogo } from '@/components/ui/pumpdesk-logo';

interface OpenJobRedirectProps {
  jobId: string;
}

const APP_STORE_URL = 'https://apps.apple.com/app/id6748926813';

export function OpenJobRedirect({ jobId }: OpenJobRedirectProps) {
  const deepLinkUrl = `pumpdesk://job/${encodeURIComponent(jobId)}`;

  useEffect(() => {
    window.location.href = deepLinkUrl;
  }, [deepLinkUrl]);

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-sm text-center space-y-5">
        <div className="flex justify-center">
          <PumpDeskLogo size="lg" showBadge={false} />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold tracking-tight text-foreground">
            Open job in PumpDesk
          </h1>
          <p className="text-sm text-muted-foreground">
            Tap below to open your assigned job in the PumpDesk Operator app and acknowledge it.
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          <a
            href={deepLinkUrl}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-500"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>Open in PumpDesk</span>
          </a>

          <a
            href={APP_STORE_URL}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Download on the App Store</span>
          </a>
        </div>
      </div>
    </main>
  );
}
