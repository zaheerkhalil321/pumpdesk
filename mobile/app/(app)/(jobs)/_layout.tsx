import React from 'react';
import { Stack } from 'expo-router';
import { useTheme } from '@/theme';

export default function JobsLayout() {
  const { colors } = useTheme();
  // The background shows behind the header's rounded corners; the default is white, also in dark mode.
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[jobId]/index" />
      <Stack.Screen name="[jobId]/details" />
      <Stack.Screen name="[jobId]/ticket" />
      <Stack.Screen name="[jobId]/signature" />
    </Stack>
  );
}
