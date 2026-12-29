import type { ReactNode } from 'react';

import { AppShell } from '@/components/layout/app-shell';
import { LiveUpdates } from '@/components/providers/live-updates';
import { getBrandTheme, getCompanyLogoUrl, getVolumeUnit } from '@/features/company/server/queries';
import { getNavCounts } from '@/features/orders/server/queries';
import { getWorkspace } from '@/features/branches/server/queries';
import { requireSession } from '@/server/session';

/** The time before anything on the page is read. */
const readTime = async () => Date.now();

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const readAt = await readTime();
  const [navCounts, logoUrl, workspace, volumeUnit, brandTheme] = await Promise.all([
    getNavCounts(),
    getCompanyLogoUrl(),
    getWorkspace(),
    getVolumeUnit(),
    getBrandTheme(),
  ]);
  return (
    <AppShell navCounts={navCounts} logoUrl={logoUrl} workspace={workspace} volumeUnit={volumeUnit} brandTheme={brandTheme} timezone={session.timezone}>
      <LiveUpdates
        companyId={session.companyId}
        timezone={session.timezone}
        readAt={readAt}
        hasCrewNews={['owner', 'admin', 'dispatcher', 'office'].includes(session.role)}
      />
      {children}
    </AppShell>
  );
}
