import React from 'react';
import { View, StyleSheet } from 'react-native';
import { onlineManager } from '@tanstack/react-query';
import { WifiOff } from 'lucide-react-native';
import { formatTimeInZone, DEFAULT_TIMEZONE } from '@/lib/dates';
import { useTheme } from '@/theme';
import { AppText } from './AppText';

export interface OfflineBarProps {
  /** Override online status; defaults to TanStack Query's onlineManager.isOnline(). */
  isOnline?: boolean;
  /** True when the last server refetch failed while showing cached data. */
  fetchFailed?: boolean;
  /** Timestamp (ms) from React Query's `dataUpdatedAt`. */
  dataUpdatedAt?: number;
  /** Timezone used to format the saved time. */
  timezone?: string;
}

export const OfflineBar: React.FC<OfflineBarProps> = ({
  isOnline,
  fetchFailed = false,
  dataUpdatedAt,
  timezone = DEFAULT_TIMEZONE,
}) => {
  const { colors, iconSizes } = useTheme();
  const online = isOnline ?? onlineManager.isOnline();

  if (online && !fetchFailed) return null;

  const savedTime =
    dataUpdatedAt && dataUpdatedAt > 0
      ? formatTimeInZone(new Date(dataUpdatedAt).toISOString(), timezone)
      : null;

  const message = savedTime
    ? `No signal. Showing info saved at ${savedTime}.`
    : "You're offline. Changes will send when you're back online.";

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.warningSoft,
          borderBottomColor: colors.warning,
        },
      ]}
      accessibilityRole="alert"
      accessibilityLabel={message}
    >
      <WifiOff
        size={iconSizes.sm}
        color={colors.warning}
        strokeWidth={iconSizes.strokeWidth}
        style={styles.icon}
      />
      <AppText variant="caption" style={[styles.text, { color: colors.warning }]}>
        {message}
      </AppText>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  icon: {
    marginRight: 6,
  },
  text: {
    fontWeight: '600',
    flexShrink: 1,
  },
});
