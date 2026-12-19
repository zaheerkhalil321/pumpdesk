import React from 'react';
import { Redirect, Stack } from 'expo-router';

/** Component showcase for development only. A release build sends any link here back to the app. */
export default function DevLayout() {
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="components" />
    </Stack>
  );
}
