import type { Metadata } from 'next';
import { OpenJobRedirect } from '@/components/deep-link/open-job-redirect';

export const metadata: Metadata = {
  title: 'Open Job — PumpDesk',
  description: 'Open your assigned job in the PumpDesk Operator app.',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

interface JobDeepLinkPageProps {
  params: Promise<{ jobId: string }>;
}

export default async function JobDeepLinkPage({ params }: JobDeepLinkPageProps) {
  const { jobId } = await params;
  return <OpenJobRedirect jobId={jobId} />;
}
