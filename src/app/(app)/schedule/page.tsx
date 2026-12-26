import { ScheduleDays } from '@/components/schedule/schedule-days';
import type { PumpLane } from '@/components/schedule/schedule-types';
import { getPumpDisplayName } from '@/features/fleet/format';
import { todayIn } from '@/features/fleet/mappers';
import { listBranches } from '@/features/branches/server/queries';
import { listCredentialAlerts, listPumps } from '@/features/fleet/server/queries';
import { onBranchBoard, scheduleWindowFor, windowCountsRange } from '@/features/orders/board-day';
import {
  getOrderFormOptions,
  listDayCounts,
  listJobOperators,
  listScheduleWindow,
  listUnassignedJobs,
} from '@/features/orders/server/queries';
import { isIsoDay } from '@/lib/date';
import { requireSession } from '@/server/session';

/**
 * The schedule. One load brings three weeks of orders; ScheduleDays shows any of those days without
 * coming back here, and asks for the next three weeks in the background.
 *
 * What the board shows is read side by side and sent first. The lists only the booking form needs
 * (customers, sites, suppliers...) are sent on as they arrive, so nobody waits for them to see the day.
 */
export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const session = await requireSession();
  const branchList = listBranches();
  const requestedBranch = typeof params.branch === 'string' ? params.branch : '';
  // Most boards are for the whole company: only a chosen branch has to be looked up before the rest.
  const chosenBranch = requestedBranch
    ? ((await branchList).find((b) => b.isActive && b.id === requestedBranch) ?? null)
    : null;
  const boardTimezone = chosenBranch?.timezone ?? session.timezone;

  const requested = typeof params.date === 'string' ? params.date : '';
  const date = isIsoDay(requested) ? requested : todayIn(boardTimezone);
  const window = scheduleWindowFor(date);
  const countsRange = windowCountsRange(window);

  const [allBranches, credentialAlerts, pumps, operators, bookings, unassigned, dayCounts] = await Promise.all([
    branchList,
    listCredentialAlerts(),
    listPumps(),
    listJobOperators(),
    listScheduleWindow(window),
    listUnassignedJobs(),
    listDayCounts(countsRange.from, countsRange.to, chosenBranch?.id),
  ]);
  const activeBranches = allBranches
    .filter((b) => b.isActive)
    .map((b) => ({ id: b.id, name: b.name, code: b.code, timezone: b.timezone }));

  // Not awaited: the booking form waits for it, the board does not. Customers of the orders on the board
  // stay pickable for Quick edit, even if made inactive since.
  const orderOptions = getOrderFormOptions(
    [...bookings, ...unassigned].flatMap((b) => (b.customerId ? [b.customerId] : [])),
  );

  // One schedule lane per real pump. Trucks and operators are one company list, whatever the branch.
  const lanes = pumps.map(
    (pump): PumpLane => ({
      id: pump.id,
      code: getPumpDisplayName(pump),
      name: `${pump.make} ${pump.model}`.trim(),
      boomLength: pump.boomLength,
      operator: pump.defaultOperator.name || null,
      branchId: pump.branchId,
      status: pump.status === 'maintenance' ? 'maintenance' : 'active',
    }),
  );
  const homePumpIds = new Set(lanes.filter((p) => p.branchId === chosenBranch?.id).map((p) => p.id));

  return (
    <ScheduleDays
      loadedDate={date}
      loadedWindow={window}
      bookings={bookings}
      pumps={lanes}
      allBranches={allBranches.map((b) => ({ id: b.id, name: b.name }))}
      credentialAlerts={credentialAlerts}
      orderOptions={orderOptions}
      operators={operators}
      defaultOperatorIds={Object.fromEntries(pumps.map((p) => [p.id, p.defaultOperator.id || null]))}
      timezone={boardTimezone}
      branches={activeBranches}
      selectedBranchId={chosenBranch?.id ?? 'all'}
      todayIso={todayIn(boardTimezone)}
      unassignedJobs={onBranchBoard(unassigned, chosenBranch?.id ?? null, homePumpIds)}
      dayCounts={dayCounts}
      canDelete={session.role === 'owner' || session.role === 'admin'}
    />
  );
}
