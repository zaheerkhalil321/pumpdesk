import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { useTheme } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';

/** Shown instead of the app closing when a screen breaks. Work waiting to be sent is not touched. */
export function ScreenCrashed({ retry }: ErrorBoundaryProps) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingHorizontal: spacing.screenPadding }]}>
      <AppText variant="title" tone="heading" style={styles.text}>
        Something went wrong
      </AppText>
      <AppText variant="body" tone="muted" style={styles.text}>
        Your saved work is still on this phone. Try again, or close the app and open it.
      </AppText>
      <Button label="Try again" variant="primary" size="lg" onPress={() => void retry()} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', gap: 16 },
  text: { textAlign: 'center' },
});
