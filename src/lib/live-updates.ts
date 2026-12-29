/**
 * When the dashboard re-reads its data after a change signal. Signals come in bursts and can arrive
 * while the tab is hidden or a form is open, so they are kept until a refresh is safe.
 */

const BURST_MS = 300;

/** The pages that show orders, crews or tickets. A change reaches them at once. */
const ORDER_PAGES = ['/schedule', '/orders', '/tickets', '/dashboard', '/map'];
const ORDER_PAGE_GAP_MS = 2_000;
const OTHER_PAGE_GAP_MS = 60_000;

/**
 * The least time between two refreshes of a page. On a busy day signals never stop, so even a page of orders
 * waits a moment; elsewhere only the counts in the side menu can change, and a minute is soon enough.
 */
export function refreshGapFor(pathname: string): number {
  const showsOrders = ORDER_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`));
  return showsOrders ? ORDER_PAGE_GAP_MS : OTHER_PAGE_GAP_MS;
}

/** Longer than this without the once-a-minute check: the computer slept, and the connection with it. */
const ASLEEP_MS = 3 * 60_000;

/**
 * Whether coming back to the tab has to read everything again. The connection stays open in the background and
 * keeps its signals waiting, so it only does when the connection was down or the computer slept. Reading for
 * nothing would also throw away the pages the browser holds, and the next click would show a loading screen.
 */
export function mustReadOnReturn({ isConnected, msSinceCheck }: { isConnected: boolean; msSinceCheck: number }): boolean {
  return !isConnected || msSinceCheck > ASLEEP_MS;
}

let holds = 0;
const releaseListeners = new Set<() => void>();

/** Keeps live updates waiting, e.g. while a form is open, so typed text is never lost. Returns the release. */
export function holdLiveUpdates(): () => void {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds === 0) releaseListeners.forEach((listener) => listener());
  };
}

export const areLiveUpdatesHeld = () => holds > 0;

/** Calls `listener` when the last open form lets go. */
export function onLiveUpdatesReleased(listener: () => void): () => void {
  releaseListeners.add(listener);
  return () => {
    releaseListeners.delete(listener);
  };
}

/**
 * Turns any number of signals into one `refresh`, run only when `canRefresh` says so and no sooner than
 * `gapMs` after the one before. The first signal after a quiet time runs at once.
 */
export function createRefreshGate(refresh: () => void, canRefresh: () => boolean, gapMs: () => number = () => 0) {
  let isPending = false;
  let lastRefreshAt = Number.NEGATIVE_INFINITY;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    if (!isPending || !canRefresh()) return;
    isPending = false;
    lastRefreshAt = Date.now();
    refresh();
  };
  /** Runs a waiting refresh, if there is one and it is allowed now. */
  const wake = () => {
    if (isPending) timer ??= setTimeout(flush, Math.max(BURST_MS, lastRefreshAt + gapMs() - Date.now()));
  };

  return {
    /** Something changed: refresh soon, or as soon as it is allowed. */
    signal: () => {
      isPending = true;
      wake();
    },
    wake,
    /** The gap changed (another page opened): a waiting refresh follows the new one. */
    retime: () => {
      if (timer) clearTimeout(timer);
      timer = null;
      wake();
    },
    stop: () => {
      if (timer) clearTimeout(timer);
      timer = null;
      isPending = false;
    },
  };
}
