import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { queryClient, QUERY_CACHE_MAX_AGE_MS } from '@/lib/query-client';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { OfflineBar } from '@/components/ui/OfflineBar';
import { ThemeProvider } from '@/theme';

const focusCallbacks: Array<() => void> = [];
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    focusCallbacks.push(cb);
  },
}));

jest.mock('lucide-react-native', () => ({
  __esModule: true,
  WifiOff: () => null,
}));

describe('queryClient server-first defaults', () => {
  it('uses staleTime 0, refetchOnMount always, and 7-day gcTime', () => {
    const defaults = queryClient.getDefaultOptions().queries;
    expect(defaults?.staleTime).toBe(0);
    expect(defaults?.refetchOnMount).toBe('always');
    expect(defaults?.gcTime).toBe(1000 * 60 * 60 * 24 * 7);
    expect(defaults?.gcTime).toBe(QUERY_CACHE_MAX_AGE_MS);
    expect(defaults?.refetchOnReconnect).toBe(true);
    expect(defaults?.refetchOnWindowFocus).toBe(true);
    expect(defaults?.networkMode).toBe('offlineFirst');
  });
});

describe('useRefetchOnFocus', () => {
  beforeEach(() => {
    focusCallbacks.length = 0;
  });

  it('skips the first focus and refetches on subsequent focuses', async () => {
    const refetch = jest.fn();
    function Probe() {
      useRefetchOnFocus(refetch);
      return null;
    }

    await render(<Probe />);
    expect(focusCallbacks.length).toBeGreaterThan(0);

    const onFocus = focusCallbacks[focusCallbacks.length - 1];
    onFocus();
    expect(refetch).not.toHaveBeenCalled();

    onFocus();
    expect(refetch).toHaveBeenCalledTimes(1);

    onFocus();
    expect(refetch).toHaveBeenCalledTimes(2);
  });
});

describe('OfflineBar', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('shows the last-saved note when onlineManager.isOnline() is false', async () => {
    onlineManager.setOnline(false);
    const savedMs = new Date('2026-12-16T19:14:00.000Z').getTime(); // 2:14 PM EST

    await render(
      <ThemeProvider>
        <OfflineBar dataUpdatedAt={savedMs} timezone="America/New_York" />
      </ThemeProvider>,
    );

    expect(screen.getByText('No signal. Showing info saved at 2:14 PM.')).toBeTruthy();
  });

  it('is hidden when online and the last fetch succeeded', async () => {
    onlineManager.setOnline(true);
    const savedMs = new Date('2026-12-16T19:14:00.000Z').getTime();

    await render(
      <ThemeProvider>
        <OfflineBar dataUpdatedAt={savedMs} timezone="America/New_York" />
      </ThemeProvider>,
    );

    expect(screen.queryByText(/No signal/)).toBeNull();
  });
});
