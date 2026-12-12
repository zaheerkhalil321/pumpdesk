import { OpenInAppButton } from '@/components/operator-link/open-in-app-button';
import { PumpDeskLogo } from '@/components/ui/pumpdesk-logo';

/** What an operator sees after tapping the dispatch text: a way into the app, and nothing about the job. */
export function OpenInAppPage({ href }: { href: string | null }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 py-10">
      <div className="w-full max-w-sm space-y-8 text-center">
        <div className="flex justify-center">
          <PumpDeskLogo size="lg" showBadge={false} />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Open this job in the PumpDesk app</h1>
        <div className="space-y-3">
          {href && <OpenInAppButton href={href} />}
          <p className="text-xs text-muted-foreground">Don&apos;t have the app? Ask dispatch.</p>
        </div>
      </div>
    </main>
  );
}
