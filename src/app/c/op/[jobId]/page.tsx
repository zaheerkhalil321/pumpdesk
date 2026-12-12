import type { Metadata } from 'next';

import { OpenInAppPage } from '@/components/operator-link/open-in-app-page';
import { isJobId, operatorAppUrl } from '@/features/notifications/operator-dispatch-text';

// The page says nothing about the job: the id in the link is the only thing it uses, and only to open the app.
export const metadata: Metadata = {
  title: 'Open this job in the PumpDesk app',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

export const dynamic = 'force-dynamic';

export default async function OpenJobPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  return <OpenInAppPage href={isJobId(jobId) ? operatorAppUrl(jobId) : null} />;
}
