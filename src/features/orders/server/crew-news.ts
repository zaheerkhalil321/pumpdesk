'use server';

import { z } from 'zod';

import { NEWS_STEPS, type CrewNewsItem, type CrewNewsKind } from '@/features/orders/crew-news';
import { authedAction } from '@/server/action';

// Read a little before the last read: a step saved at that very moment may not have been visible yet.
const OVERLAP_MS = 10_000;
// Older news is no news: the board already shows it.
const MAX_AGE_MS = 15 * 60_000;
// An acknowledge is saved only with the phone's own time, which a phone without signal sends late, so it is
// looked for further back. The reader shows each one once.
const ACKNOWLEDGE_AGE_MS = 12 * 60 * 60_000;

const crewNewsSchema = z.object({ since: z.string().datetime().nullable() });

/** What crews did since the last read, oldest first. With no `since`, everything recent: what is already known. */
export const getCrewNews = authedAction({
  schema: crewNewsSchema,
  roles: ['owner', 'admin', 'dispatcher', 'office'],
  run: async ({ input, supabase }) => {
    const now = Date.now();
    const readAt = new Date(now).toISOString();
    const since = input.since ? Date.parse(input.since) - OVERLAP_MS : 0;
    const from = new Date(Math.max(since, now - MAX_AGE_MS)).toISOString();

    const who = 'employee:employees(first_name, last_name), job:jobs(job_number, timezone, customer:customers(business_name))';
    const [steps, tickets, acknowledged] = await Promise.all([
      supabase
        .from('job_step_events')
        .select(`id, step, at, recorded_at, ${who}`)
        .in('step', [...NEWS_STEPS])
        .is('undone_at', null)
        .gte('recorded_at', from)
        .order('recorded_at'),
      supabase
        .from('work_tickets')
        .select(`id, submitted_at, ${who}`)
        .eq('status', 'submitted')
        .gte('submitted_at', from)
        .order('submitted_at'),
      supabase
        .from('job_employee_assignments')
        .select(`id, acknowledged_at, ${who}`)
        .is('released_at', null)
        .gte('acknowledged_at', new Date(now - ACKNOWLEDGE_AGE_MS).toISOString())
        .order('acknowledged_at'),
    ]);
    if (steps.error) throw steps.error;
    if (tickets.error) throw tickets.error;
    if (acknowledged.error) throw acknowledged.error;

    type Row = (typeof tickets.data)[number];
    const toItem = (id: string, kind: CrewNewsKind, at: string, row: Pick<Row, 'employee' | 'job'>): CrewNewsItem[] =>
      // A deleted order is hidden from the dashboard, so it makes no news either.
      row.job
        ? [
            {
              id,
              kind,
              at,
              operator: [row.employee?.first_name, row.employee?.last_name].filter(Boolean).join(' '),
              orderNumber: row.job.job_number,
              customer: row.job.customer?.business_name ?? '',
              timezone: row.job.timezone,
            },
          ]
        : [];

    const dated = [
      ...acknowledged.data.flatMap((row) =>
        row.acknowledged_at
          ? // A job acknowledged again after it was moved is news again, so the time is part of the id.
            toItem(`${row.id}:${row.acknowledged_at}`, 'acknowledged', row.acknowledged_at, row).map((item) => ({
              item,
              savedAt: row.acknowledged_at!,
            }))
          : [],
      ),
      ...steps.data.flatMap((row) =>
        toItem(row.id, row.step as CrewNewsKind, row.at, row).map((item) => ({ item, savedAt: row.recorded_at })),
      ),
      ...tickets.data.flatMap((row) =>
        row.submitted_at
          ? toItem(row.id, 'ticket_submitted', row.submitted_at, row).map((item) => ({ item, savedAt: row.submitted_at! }))
          : [],
      ),
    ];
    dated.sort((a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt));
    return { news: dated.map(({ item }) => item), readAt };
  },
});
