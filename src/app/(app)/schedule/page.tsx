import { parseISO } from 'date-fns';

import { ScheduleBoard } from '@/components/schedule/schedule-board';
import type { PumpLane } from '@/components/schedule/schedule-types';
import { getPumpDisplayName } from '@/features/fleet/format';
import { todayIn } from '@/features/fleet/mappers';
import { listCredentialAlerts, listPumps } from '@/features/fleet/server/queries';
import { countsRangeFor } from '@/features/orders/day-counts-range';
import { getOrderFormOptions, listDayCounts, listSchedule, listWeekSchedule } from '@/features/orders/server/queries';
import type { ScheduleViewMode } from '@/components/schedule/schedule-types';
import { requireSession } from '@/server/session';

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const session = await requireSession();
  const requested = typeof params.date === 'string' ? params.date : '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : todayIn(session.timezone);
  // ?view=week shows the week's jobs, one card each. Without a view the board picks day or list by screen size.
  const view: ScheduleViewMode | null =
    params.view === 'week' || params.view === 'day' || params.view === 'list' ? params.view : null;
  // Job counts for every day the month calendar and the week row show around the open day.
  const countsRange = countsRangeFor(parseISO(date));

  const [credentialAlerts, pumps, schedule, dayCounts, weekBookings] = await Promise.all([
    listCredentialAlerts(),
    listPumps(),
    listSchedule(date),
    listDayCounts(countsRange.from, countsRange.to),
    view === 'week' ? listWeekSchedule(date) : Promise.resolve(null),
  ]);
  // Customers of the orders on the board stay pickable for Quick edit, even if made inactive since.
  const orderOptions = await getOrderFormOptions(
    [...schedule.bookings, ...schedule.unassigned, ...(weekBookings ?? [])].flatMap((b) => (b.customerId ? [b.customerId] : [])),
  );

  // One schedule lane per real pump.
  const lanes: PumpLane[] = pumps.map((pump) => ({
    id: pump.id,
    code: getPumpDisplayName(pump),
    name: `${pump.make} ${pump.model}`.trim(),
    boomLength: pump.boomLength,
    operator: pump.defaultOperator.name || null,
    status: pump.status === 'maintenance' ? 'maintenance' : 'active',
  }));

  return (
    <ScheduleBoard
      credentialAlerts={credentialAlerts}
      pumps={lanes}
      orderOptions={orderOptions}
      date={date}
      timezone={session.timezone}
      bookings={schedule.bookings}
      view={view}
      weekBookings={weekBookings}
      todayIso={todayIn(session.timezone)}
      unassignedJobs={schedule.unassigned}
      dayCounts={dayCounts}
      canDelete={session.role === 'owner' || session.role === 'admin'}
    />
  );
}
