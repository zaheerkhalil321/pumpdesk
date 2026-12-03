import type { ReactNode } from 'react';

import { AppShell } from '@/components/layout/app-shell';
import { getCompanyLogoUrl, getVolumeUnit } from '@/features/company/server/queries';
import { getNavCounts } from '@/features/orders/server/queries';
import { getWorkspace } from '@/features/branches/server/queries';
import { requireSession } from '@/server/session';

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSession();
  const [navCounts, logoUrl, workspace, volumeUnit] = await Promise.all([
    getNavCounts(),
    getCompanyLogoUrl(),
    getWorkspace(),
    getVolumeUnit(),
  ]);
  return (
    <AppShell navCounts={navCounts} logoUrl={logoUrl} workspace={workspace} volumeUnit={volumeUnit}>
      {children}
    </AppShell>
  );
}
