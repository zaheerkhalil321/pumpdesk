import React, { useState } from 'react';
import { View, StyleSheet, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, AppText, Card, ListRow, useTopAlert } from '@/components/ui';
import { ClockCard } from '@/components/timeclock/ClockCard';
import { useTimeClock } from '@/hooks/useTimeClock';
import { useAuth } from '@/hooks/useAuth';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { useTheme } from '@/theme';
import { useTabBarSpace } from '@/components/ui/TabBar';
import {
  formatDateInZone,
  formatHoursMinutes,
  formatLocalDayLabel,
  formatLocalTime,
  DEFAULT_TIMEZONE,
} from '@/lib/dates';

/** Midnight today, in phone time. */
function startOfToday(now: number): Date {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function startedBeforeToday(iso: string, now: number): boolean {
  return new Date(iso).getTime() < startOfToday(now).getTime();
}

/** "6:02 AM" for a shift started today; "Sun, Dec 13 · 5:00 PM" for one left open from an earlier day. */
function clockedInLabel(iso: string, now: number): string {
  const time = formatLocalTime(iso);
  return startedBeforeToday(iso, now) ? `${formatLocalDayLabel(new Date(iso))} · ${time}` : time;
}

export default function TimeClockScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const tabBarSpace = useTabBarSpace();
  const { operator } = useAuth();
  const { showAlert } = useTopAlert();
  const { openEntry, now, workedToday, workedWeek, clockIn, clockOut, refetch, loadFailed } =
    useTimeClock();
  const [pulling, setPulling] = useState(false);

  // Hours can change in the office, so reload whenever the tab comes back into view.
  useRefetchOnFocus(refetch);

  const handleRefresh = async () => {
    setPulling(true);
    try {
      await refetch();
    } finally {
      setPulling(false);
    }
  };

  const handleClockIn = () => {
    clockIn();
    showAlert('Clocked in', { message: 'Your time is being recorded.' });
  };

  const handleClockOut = () => {
    clockOut();
    showAlert('Clocked out', { message: `${formatHoursMinutes(workedToday)} recorded today.` });
  };

  return (
    <Screen
      scroll
      padded
      bottomInset={false}
      refreshControl={
        <RefreshControl refreshing={pulling} onRefresh={handleRefresh} tintColor={colors.primary} />
      }
    >
      <View style={[styles.content, { paddingBottom: tabBarSpace }]}>
        <View style={styles.header}>
          <AppText variant="display" tone="heading" accessibilityRole="header">
            Time clock
          </AppText>
          <AppText variant="body" tone="muted" style={styles.date}>
            {formatDateInZone(new Date(now), operator?.timezone ?? DEFAULT_TIMEZONE)}
          </AppText>
          {loadFailed ? (
            <AppText variant="small" tone="danger" style={styles.date}>
              Couldn&apos;t load your hours. Pull down to try again.
            </AppText>
          ) : null}
        </View>

        <ClockCard
          clockedInSince={openEntry ? clockedInLabel(openEntry.clockedInAt, now) : null}
          openFromEarlierDay={!!openEntry && startedBeforeToday(openEntry.clockedInAt, now)}
          workedTodayMs={workedToday}
          onClockIn={handleClockIn}
          onClockOut={handleClockOut}
        />

        <Card tone="default" style={styles.rows}>
          <ListRow label="This week" value={formatHoursMinutes(workedWeek)} showChevron={false} />
          <ListRow
            label="My timesheets"
            onPress={() => router.push('/(app)/time-clock/timesheets')}
            showDivider={false}
          />
          {/* v2: Request a correction is hidden for now
          <ListRow label="Request a correction" onPress={() => {}} showDivider={false} />
          */}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 16,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 20,
  },
  date: {
    marginTop: 4,
  },
  rows: {
    padding: 0,
    overflow: 'hidden',
    marginTop: 20,
  },
});
