import { redirect } from 'next/navigation';

import { getOperator, listBranchOptions, listPumps } from '@/features/fleet/server/queries';
import { requireSession } from '@/server/session';
import { OperatorDetailView } from './operator-detail-view';

const CREW_EDITORS = ['owner', 'admin', 'dispatcher'] as const;

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function OperatorDetailPage({ params }: PageProps) {
  const { id } = await params;
  const [session, operator, pumps, branchOptions] = await Promise.all([
    requireSession(),
    getOperator(id),
    listPumps(),
    listBranchOptions(),
  ]);
  // A deleted or unknown operator has no page: send people to the list rather than an empty screen.
  if (!operator) redirect('/operators');
  const canEditCrew = (CREW_EDITORS as readonly string[]).includes(session.role);
  return (
    <OperatorDetailView operator={operator} pumps={pumps} branchOptions={branchOptions} canEditCrew={canEditCrew} />
  );
}
