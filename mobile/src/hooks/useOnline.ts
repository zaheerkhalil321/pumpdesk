import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { onlineManager } from '@tanstack/react-query';
import { outbox, api } from '@/api';

const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange);
const isOnlineNow = () => onlineManager.isOnline();

/** Sends what is queued. processQueue reads the saved queue first, so the last run's taps go too. */
function sendQueued() {
  outbox.processQueue(api).catch(() => {});
}

const RETRY_MS = 30_000;

/** While something is unsent, tries again every 30s: on weak signal no event ever says "back online". */
export function useOutboxRetry() {
  useEffect(() => {
    const id = setInterval(() => {
      if (AppState.currentState === 'active' && onlineManager.isOnline()) sendQueued();
    }, RETRY_MS);
    return () => clearInterval(id);
  }, []);
}

/**
 * Online status for the screens. Follows TanStack Query's onlineManager (fed by NetInfo, plus a server
 * check while offline: see setupQueryLifecycle), so the "No signal" bar and data loading always agree.
 */
export function useOnline() {
  const isOnline = useSyncExternalStore(subscribe, isOnlineNow, isOnlineNow);

  useEffect(() => {
    // Read the saved queue right away, even offline, so pending taps show as pending.
    outbox.init().catch(() => {});
  }, []);

  useEffect(() => {
    // Send changes saved while offline as soon as we are back online, and on opening the app.
    if (isOnline) sendQueued();
  }, [isOnline]);

  useEffect(() => {
    // Coming back to the app (from Maps, a call, the home screen) is another chance to send.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && onlineManager.isOnline()) sendQueued();
    });
    return () => sub.remove();
  }, []);

  return isOnline;
}
