import React from 'react';
import { Stack } from 'expo-router';
import { useTheme } from '@/theme';

// Keeps the Jobs list under a job opened from a link, so Back and the swipe gesture both work.
export const unstable_settings = { anchor: 'index' };

export default function JobsLayout() {
  const { colors } = useTheme();
  // The background shows behind the header's rounded corners; the default is white, also in dark mode.
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[jobId]/index" />
      <Stack.Screen name="[jobId]/details" />
      <Stack.Screen name="[jobId]/ticket" />
      {/* No swipe-back here: a left-to-right signature stroke would close the screen mid-signature. The Back
          button still works. */}
      <Stack.Screen name="[jobId]/signature" options={{ gestureEnabled: false, fullScreenGestureEnabled: false }} />
    </Stack>
  );
}
