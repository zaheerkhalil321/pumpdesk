import { QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError } from '@/api/types';

export const QUERY_CACHE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
export const QUERY_CACHE_BUSTER = '2';
export const FAILED_LOAD_RETRY_MS = 15_000;

/** The server's answer will not change by asking again (a job given to someone else, one that is gone). */
function isFinalRefusal(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 'forbidden' || error.code === 'not_found');
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: QUERY_CACHE_MAX_AGE_MS,
      staleTime: 0,
      refetchOnMount: 'always',
      refetchOnReconnect: true,
      refetchOnWindowFocus: true,
      retry: (failures, error) => failures < 2 && !isFinalRefusal(error),
      // While the last load failed, try again every 15s. On weak signal the phone never reports "offline",
      // so no reconnect event fires when data comes back; without this the "No signal" bar stays until a pull.
      refetchInterval: (query) => 
        query.state.status === 'error' && !isFinalRefusal(query.state.error) ? FAILED_LOAD_RETRY_MS : false,
      networkMode: 'offlineFirst',
    },
  },
});

export const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: '@pumpdesk/query-cache',
});
