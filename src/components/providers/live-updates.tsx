'use client';

import { useEffect, useRef, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { boardNowIn } from '@/components/schedule/live-status';
import { createCrewNewsReader, crewNewsText, hasFinishedJob, MAX_NEWS_POPUPS, type CrewNewsItem } from '@/features/orders/crew-news';
import { getCrewNews } from '@/features/orders/server/crew-news';
import { alertForNews, readyAlertSound } from '@/lib/alert-sound';
import {
  areLiveUpdatesHeld,
  createRefreshGate,
  holdLiveUpdates,
  mustReadOnReturn,
  onLiveUpdatesReleased,
  refreshGapFor,
} from '@/lib/live-updates';
import { createClient } from '@/lib/supabase-browser';

const CHECK_MS = 60_000;
const POPUP_MS = 8_000;
// Signals this long before the page was read are asked for again: their change may have been saved just after.
const MISSED_OVERLAP_MS = 5_000;
// The signals an operator's acknowledge, step or ticket sends; other changes have no pop-up to look for.
const CREW_TABLES: readonly unknown[] = ['job_employee_assignments', 'job_step_events', 'work_tickets'];

/** Keeps live updates waiting while `active`. For forms whose typed text a refresh could wipe. */
export function useHoldLiveUpdates(active = true) {
  useEffect(() => (active ? holdLiveUpdates() : undefined), [active]);
}

/** One pop-up per thing a crew did, or a single one when many come at once. */
function showCrewNews(news: CrewNewsItem[], openOrder: (orderNumber: string) => void) {
  if (news.length > MAX_NEWS_POPUPS) {
    const latest = crewNewsText(news[news.length - 1]);
    toast.info(`${news.length} crew updates`, {
      description: `Latest: ${latest.title}. ${latest.description}`,
      duration: POPUP_MS,
    });
    return;
  }
  for (const item of news) {
    const { title, description } = crewNewsText(item);
    toast.info(title, {
      id: item.id,
      description,
      duration: POPUP_MS,
      action: { label: 'Open order', onClick: () => openOrder(item.orderNumber) },
    });
  }
}

/**
 * The one live listener for the whole dashboard. The database sends a signal to the company's private
 * channel whenever an order, its crew, steps or ticket change (migration 0056), from the operator app or
 * from another dispatcher. The open page then re-reads its data; the signal itself carries none. Pages without
 * orders on them do so at most once a minute, and a change they left waiting is read as soon as one with orders opens.
 * On joining, the server sends the signals the page missed since it was read, so nothing is read twice for nothing.
 * With `hasCrewNews`, the crew's steps also show as pop-ups and ring a bell, on any page and over open forms.
 */
export function LiveUpdates({
  companyId,
  timezone,
  readAt,
  hasCrewNews,
}: {
  companyId: string;
  timezone: string;
  /** When the server read the open page's data, in milliseconds. */
  readAt: number;
  hasCrewNews: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const readAtRef = useRef(readAt);
  const gateRef = useRef<ReturnType<typeof createRefreshGate> | null>(null);
  const [isRefreshing, startRefresh] = useTransition();
  const isRefreshingRef = useRef(false);
  // Settings screens are forms from top to bottom, and nothing on them comes from the operator app.
  useHoldLiveUpdates(pathname.startsWith('/settings'));

  useEffect(() => {
    pathRef.current = pathname;
    gateRef.current?.retime();
  }, [pathname]);

  useEffect(() => {
    readAtRef.current = readAt;
  }, [readAt]);

  // One refresh at a time: a new one would throw away the answer of the last.
  useEffect(() => {
    isRefreshingRef.current = isRefreshing;
    if (!isRefreshing) gateRef.current?.wake();
  }, [isRefreshing]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`company:${companyId}:live`, {
      config: { private: true, broadcast: { replay: { since: readAtRef.current - MISSED_OVERLAP_MS, limit: 25 } } },
    });
    const gate = createRefreshGate(
      () => startRefresh(() => router.refresh()),
      () => document.visibilityState === 'visible' && !areLiveUpdatesHeld() && !isRefreshingRef.current,
      () => refreshGapFor(pathRef.current),
    );
    gateRef.current = gate;
    let isConnected = false;
    let hasJoined = false;
    let isStopped = false;

    const openOrder = (orderNumber: string) => {
      const href = `/orders/${orderNumber}`;
      // With a form open, leaving this page would lose what is typed in it.
      if (areLiveUpdatesHeld()) window.open(href, '_blank', 'noopener');
      else router.push(href);
    };
    const readNews = createCrewNewsReader(
      async (since) => {
        const result = await getCrewNews({ since });
        return result.ok ? result.data : null;
      },
      (news) => {
        if (isStopped) return;
        showCrewNews(news, openOrder);
        void alertForNews(news[news.length - 1].id, hasFinishedJob(news) ? 'done' : 'bell');
      },
    );
    // Pop-ups and the bell don't wait for open forms (they change nothing on the page), nor for the tab to be
    // looked at: a pop-up that comes in the background stays until dispatch is back.
    const newsGate = createRefreshGate(
      () => void readNews(),
      () => true,
    );
    const offSound = hasCrewNews ? readyAlertSound() : undefined;
    const signalAll = () => {
      gate.signal();
      if (hasCrewNews) newsGate.signal();
    };
    if (hasCrewNews) void readNews();

    channel.on('broadcast', { event: 'changed' }, ({ payload }) => {
      gate.signal();
      if (hasCrewNews && CREW_TABLES.includes(payload?.table)) newsGate.signal();
    });
    // The private channel needs the signed-in user's token before it joins.
    void supabase.realtime.setAuth().then(() => {
      if (isStopped) return;
      channel.subscribe((status) => {
        isConnected = status === 'SUBSCRIBED';
        if (!isConnected) return;
        // The first time, missed signals are sent again (replay). After a lost connection, read once.
        if (hasJoined) signalAll();
        hasJoined = true;
      });
    });

    // Back on the tab: read what changed meanwhile, or everything when the signals may have been missed.
    let lastCheckAt = Date.now();
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const mustRead = mustReadOnReturn({ isConnected, msSinceCheck: Date.now() - lastCheckAt });
      lastCheckAt = Date.now();
      if (mustRead) signalAll();
      else gate.wake();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const offRelease = onLiveUpdatesReleased(gate.wake);

    // No data is read here while the listener is connected, except when the shop's day changes at midnight
    // or after the computer slept.
    let day = boardNowIn(timezone).date;
    const check = setInterval(() => {
      const wasAsleep = mustReadOnReturn({ isConnected, msSinceCheck: Date.now() - lastCheckAt });
      lastCheckAt = Date.now();
      const today = boardNowIn(timezone).date;
      if (!wasAsleep && today === day) return;
      day = today;
      signalAll();
    }, CHECK_MS);

    return () => {
      isStopped = true;
      gateRef.current = null;
      clearInterval(check);
      document.removeEventListener('visibilitychange', onVisibility);
      offRelease();
      gate.stop();
      newsGate.stop();
      offSound?.();
      void supabase.removeChannel(channel);
    };
  }, [companyId, hasCrewNews, router, timezone]);

  return null;
}
