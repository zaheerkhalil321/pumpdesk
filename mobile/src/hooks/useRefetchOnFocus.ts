import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from 'expo-router';

/**
 * Calls `refetch` whenever a screen comes back into focus.
 * Skips the very first focus because the initial mount already triggers a fetch.
 */
export function useRefetchOnFocus(refetch: () => unknown): void {
  const firstFocusRef = useRef(true);
  const refetchRef = useRef(refetch);

  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  useFocusEffect(
    useCallback(() => {
      if (firstFocusRef.current) {
        firstFocusRef.current = false;
        return;
      }
      refetchRef.current();
    }, []),
  );
}
