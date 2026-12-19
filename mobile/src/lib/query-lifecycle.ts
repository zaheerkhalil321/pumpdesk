import { AppState, Platform, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { focusManager, onlineManager } from '@tanstack/react-query';

export const OFFLINE_PROBE_MS = 15_000;
const PROBE_TIMEOUT_MS = 5_000;

/** Any HTTP answer from our server (even 401) means the network works. */
export async function serverAnswers(baseUrl: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (!baseUrl) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    await fetchImpl(`${baseUrl}/auth/v1/health`, { method: 'GET', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Connects TanStack Query's focusManager and onlineManager to React Native's AppState and NetInfo.
 * Active queries refetch whenever the operator returns from another app (Maps, Phone) or regains signal.
 *
 * NetInfo can stay "disconnected" after the signal is back (seen on iOS after a network change), and while
 * offline the app sends no requests, so it would never find out. While offline we ask our server every 15s;
 * if it answers, we are online again.
 */
export function setupQueryLifecycle(
  probeBaseUrl: string = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
): () => void {
  let probe: ReturnType<typeof setInterval> | null = null;
  const stopProbe = () => {
    if (probe) clearInterval(probe);
    probe = null;
  };

  onlineManager.setEventListener((setOnline) => {
    const startProbe = () => {
      if (probe || !probeBaseUrl) return;
      probe = setInterval(() => {
        void serverAnswers(probeBaseUrl).then((ok) => {
          if (ok && !onlineManager.isOnline()) {
            stopProbe();
            setOnline(true);
          }
        });
      }, OFFLINE_PROBE_MS);
    };

    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = !!state.isConnected;
      setOnline(online);
      if (online) stopProbe();
      else startProbe();
    });
    return () => {
      unsubscribe();
      stopProbe();
    };
  });

  const onAppStateChange = (status: AppStateStatus) => {
    if (Platform.OS !== 'web') {
      focusManager.setFocused(status === 'active');
    }
  };

  const sub = AppState.addEventListener('change', onAppStateChange);
  return () => {
    sub.remove();
    stopProbe();
  };
}
