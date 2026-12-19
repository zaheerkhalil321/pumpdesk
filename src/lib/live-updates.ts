/**
 * When the dashboard re-reads its data after a change signal. Signals come in bursts and can arrive
 * while the tab is hidden or a form is open, so they are kept until a refresh is safe.
 */

const BURST_MS = 300;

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

/** Turns any number of signals into one `refresh`, run only when `canRefresh` says so. */
export function createRefreshGate(refresh: () => void, canRefresh: () => boolean) {
  let isPending = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    if (!isPending || !canRefresh()) return;
    isPending = false;
    refresh();
  };
  /** Runs a waiting refresh, if there is one and it is allowed now. */
  const wake = () => {
    if (isPending) timer ??= setTimeout(flush, BURST_MS);
  };

  return {
    /** Something changed: refresh soon, or as soon as it is allowed. */
    signal: () => {
      isPending = true;
      wake();
    },
    wake,
    stop: () => {
      if (timer) clearTimeout(timer);
      timer = null;
      isPending = false;
    },
  };
}
