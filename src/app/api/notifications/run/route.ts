import { timingSafeEqual } from 'node:crypto';

import { NextResponse } from 'next/server';

import { processNotificationDeliveries } from '@/features/notifications/server/process-deliveries';
import { errorFields, log } from '@/server/log';

export const dynamic = 'force-dynamic';

function isAuthorized(request: Request): boolean {
  const secret = process.env.NOTIFICATIONS_RUN_SECRET;
  if (!secret) return false;
  const header = request.headers.get('authorization') ?? '';
  const given = Buffer.from(header.startsWith('Bearer ') ? header.slice(7) : '');
  const wanted = Buffer.from(secret);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** Called every minute by the database (pg_cron). Sends the queued customer texts. */
export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    log('warn', 'sender_route', 'unauthorized', { secretSet: Boolean(process.env.NOTIFICATIONS_RUN_SECRET) });
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  try {
    const counts = await processNotificationDeliveries();
    if (counts.claimed > 0) log('info', 'sender_route', 'run', { ...counts });
    return NextResponse.json(counts);
  } catch (error) {
    log('error', 'sender_route', 'run_failed', errorFields(error));
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
