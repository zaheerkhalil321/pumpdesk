import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { queryClient, FAILED_LOAD_RETRY_MS } from '@/lib/query-client';

// jest.mock calls are hoisted above the imports.
jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('@tanstack/query-async-storage-persister', () => ({ createAsyncStoragePersister: () => ({}) }));

describe('query client: failed loads retry on their own', () => {
  const interval = queryClient.getDefaultOptions().queries?.refetchInterval as (q: unknown) => number | false;

  it('retries every 15s while the last load failed', () => {
    expect(interval({ state: { status: 'error' } })).toBe(FAILED_LOAD_RETRY_MS);
  });

  it('does not poll once loading works', () => {
    expect(interval({ state: { status: 'success' } })).toBe(false);
    expect(interval({ state: { status: 'pending' } })).toBe(false);
  });

  it('a failed query refetches without any reconnect event, and the error clears', async () => {
    jest.useFakeTimers();
    const client = new QueryClient({ defaultOptions: { queries: { ...queryClient.getDefaultOptions().queries, retry: false } } });
    let fail = true;
    const observer = new QueryObserver(client, {
      queryKey: ['x'],
      queryFn: async () => {
        if (fail) throw new Error('no signal');
        return 'ok';
      },
    });
    const unsub = observer.subscribe(() => {});
    await jest.advanceTimersByTimeAsync(10);
    expect(observer.getCurrentResult().isError).toBe(true);
    fail = false; // signal is back, but the phone never said it was offline
    await jest.advanceTimersByTimeAsync(FAILED_LOAD_RETRY_MS + 10);
    expect(observer.getCurrentResult().isError).toBe(false);
    expect(observer.getCurrentResult().data).toBe('ok');
    unsub();
    client.clear();
    jest.useRealTimers();
  });
});
