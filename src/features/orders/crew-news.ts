import { formatInTimeZone } from 'date-fns-tz';

/** Every step an operator taps on the phone is news for dispatch, in order. */
export const NEWS_STEPS = [
  'arrived_shop',
  'departed_shop',
  'arrived_site',
  'started_pumping',
  'finished_pumping',
  'departed_site',
] as const;

export type CrewNewsKind = (typeof NEWS_STEPS)[number] | 'acknowledged' | 'ticket_submitted';

export type CrewNewsItem = {
  id: string;
  kind: CrewNewsKind;
  operator: string;
  orderNumber: string;
  customer: string;
  /** When it happened, which can be earlier than when a phone without signal sent it. */
  at: string;
  timezone: string;
};

/** More than this at once (back from a break, say) becomes a single pop-up. */
export const MAX_NEWS_POPUPS = 3;

const WHAT_HAPPENED: Record<CrewNewsKind, string> = {
  acknowledged: 'acknowledged the job',
  arrived_shop: 'arrived at the shop',
  departed_shop: 'left the shop',
  arrived_site: 'arrived on site',
  started_pumping: 'started pumping',
  finished_pumping: 'finished pumping',
  departed_site: 'left the job site',
  ticket_submitted: 'turned in the work ticket',
};

/** The news that finishes a job for the crew: they left the site, or sent the ticket. */
const FINISHES_JOB: ReadonlySet<CrewNewsKind> = new Set(['departed_site', 'ticket_submitted']);

/** True when any of this news finishes a job, which has a sound of its own. */
export function hasFinishedJob(news: CrewNewsItem[]): boolean {
  return news.some((item) => FINISHES_JOB.has(item.kind));
}

/** The words of one pop-up: who did what, then which order and when. */
export function crewNewsText(item: CrewNewsItem): { title: string; description: string } {
  return {
    title: `${item.operator || 'The operator'} ${WHAT_HAPPENED[item.kind]}`,
    description: [item.orderNumber, item.customer, formatInTimeZone(item.at, item.timezone, 'h:mm a')]
      .filter(Boolean)
      .join(' · '),
  };
}

type CrewNewsPage = { news: CrewNewsItem[]; readAt: string };

/**
 * Reads crew news on demand and hands over each item once. What the first read finds is already on the
 * board, so it only counts as seen: opening the dashboard never replays what happened before.
 */
export function createCrewNewsReader(
  fetchNews: (since: string | null) => Promise<CrewNewsPage | null>,
  show: (news: CrewNewsItem[]) => void,
) {
  let since: string | null = null;
  let isReading = false;
  let readAgain = false;
  const seen = new Set<string>();

  const read = async (): Promise<void> => {
    if (isReading) {
      readAgain = true;
      return;
    }
    isReading = true;
    try {
      const page = await fetchNews(since);
      if (page) {
        const isFirstRead = since === null;
        since = page.readAt;
        const fresh = page.news.filter((item) => !seen.has(item.id));
        fresh.forEach((item) => seen.add(item.id));
        if (!isFirstRead && fresh.length > 0) show(fresh);
      }
    } catch {
      // No connection: the next read starts from the same point, so nothing is skipped.
    } finally {
      isReading = false;
    }
    if (readAgain) {
      readAgain = false;
      await read();
    }
  };
  return read;
}
