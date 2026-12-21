import React, { useState } from 'react';
import { View, StyleSheet, Pressable, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Clock, CalendarDays } from 'lucide-react-native';
import { Screen, AppText, EmptyState, BackButton } from '@/components/ui';
import { useTabBarSpace } from '@/components/ui/TabBar';
import { DayCard } from '@/components/timeclock/DayCard';
import { WeekChart } from '@/components/timeclock/WeekChart';
import { DatePickerSheet } from '@/components/timeclock/DatePickerSheet';
import { useClockTimeZone, useMinuteNow, useTimeEntries } from '@/hooks/useTimeClock';
import { dayRange, overlapsRange, weekRange, workedBetween } from '@/features/time-clock';
import { formatWeekRange, fromPickerDate, startOfDayInZone, startOfWeekInZone, toPickerDate } from '@/lib/dates';
import { useTheme } from '@/theme';

// The phone's date picker has no web version, so the week label is only tappable on phones.
const CAN_PICK_DATE = Platform.OS !== 'web';

export default function TimesheetsScreen() {
  const router = useRouter();
  const { colors, radius, iconSizes } = useTheme();
  const tabBarSpace = useTabBarSpace();
  const timeZone = useClockTimeZone();
  const [weekStart, setWeekStart] = useState(() => startOfWeekInZone(new Date(), timeZone));
  const [pickerOpen, setPickerOpen] = useState(false);

  const { to: weekEnd } = weekRange(weekStart, timeZone);
  const { data: entries = [] } = useTimeEntries(weekStart, weekEnd);
  const now = useMinuteNow(entries.some((e) => !e.clockedOutAt));
  const isCurrentWeek = now >= weekStart.getTime() && now < weekEnd.getTime();
  const weekTotal = workedBetween(entries, weekStart, weekEnd, now);

  const week = Array.from({ length: 7 }, (_, i) => {
    const { from: start, to: end } = dayRange(startOfDayInZone(weekStart, timeZone, i), timeZone);
    const dayEntries = entries.filter((e) => overlapsRange(e, start, end, now));
    return { start, entries: dayEntries, worked: workedBetween(dayEntries, start, end, now) };
  });
  // Newest day first, only days with time on them.
  const workedDays = week.filter((d) => d.worked > 0).reverse();
  const todayIndex = isCurrentWeek ? (toPickerDate(new Date(now), timeZone).getDay() + 6) % 7 : null;

  const shiftWeek = (weeks: number) =>
    setWeekStart(startOfDayInZone(weekStart, timeZone, weeks * 7));

  return (
    <Screen scroll padded bottomInset={false}>
      <View style={[styles.content, { paddingBottom: tabBarSpace }]}>
        <BackButton onPress={() => router.back()} label="Time clock" />

        <AppText variant="display" tone="heading" accessibilityRole="header" style={styles.title}>
          My timesheets
        </AppText>

        <View
          style={[
            styles.weekBar,
            { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
          ]}
        >
          <Pressable
            onPress={() => shiftWeek(-1)}
            style={styles.arrow}
            accessibilityRole="button"
            accessibilityLabel="Previous week"
          >
            <ChevronLeft size={iconSizes.md} color={colors.heading} strokeWidth={2.2} />
          </Pressable>
          <Pressable
            onPress={CAN_PICK_DATE ? () => setPickerOpen(true) : undefined}
            disabled={!CAN_PICK_DATE}
            style={styles.weekLabel}
            accessibilityRole="button"
            accessibilityLabel={`Week of ${formatWeekRange(weekStart, timeZone)}. Pick a day`}
          >
            {CAN_PICK_DATE ? (
              <CalendarDays size={iconSizes.sm} color={colors.primary} strokeWidth={2.2} />
            ) : null}
            <AppText variant="bodyStrong" tone="heading">
              {formatWeekRange(weekStart, timeZone)}
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => shiftWeek(1)}
            disabled={isCurrentWeek}
            style={[styles.arrow, isCurrentWeek ? styles.arrowDisabled : null]}
            accessibilityRole="button"
            accessibilityLabel="Next week"
            accessibilityState={{ disabled: isCurrentWeek }}
          >
            <ChevronRight size={iconSizes.md} color={colors.heading} strokeWidth={2.2} />
          </Pressable>
        </View>

        {!isCurrentWeek ? (
          <Pressable
            onPress={() => setWeekStart(startOfWeekInZone(new Date(), timeZone))}
            style={styles.thisWeek}
            accessibilityRole="button"
          >
            <AppText variant="small" tone="link">
              Back to this week
            </AppText>
          </Pressable>
        ) : null}

        <View style={styles.chart}>
          <WeekChart days={week.map((d) => d.worked)} totalMs={weekTotal} todayIndex={todayIndex} />
        </View>

        {workedDays.length === 0 ? (
          <EmptyState
            card
            title="No time recorded this week"
            icon={<Clock size={44} color={colors.mutedForeground} strokeWidth={1.6} />}
          >
            {/* v2: Request a correction is hidden for now
            <Button label="Request a correction" variant="outline" size="md" onPress={() => {}} />
            */}
          </EmptyState>
        ) : (
          workedDays.map((day) => (
            <DayCard
              key={day.start.toISOString()}
              day={day.start}
              entries={day.entries}
              workedMs={day.worked}
              now={now}
              timeZone={timeZone}
            />
          ))
        )}
      </View>

      <DatePickerSheet
        visible={pickerOpen}
        initialDate={toPickerDate(weekStart, timeZone)}
        maximumDate={toPickerDate(new Date(now), timeZone)}
        onSelect={(date) => {
          setWeekStart(startOfWeekInZone(new Date(fromPickerDate(date, timeZone)), timeZone));
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 0, // back button right under the status bar, as on the job screens
    paddingBottom: 40,
  },
  title: {
    marginTop: 4,
    marginBottom: 20,
  },
  weekBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingHorizontal: 4,
  },
  arrow: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowDisabled: {
    opacity: 0.3,
  },
  weekLabel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
  },
  thisWeek: {
    alignSelf: 'center',
    paddingVertical: 10,
  },
  chart: {
    marginTop: 16,
    marginBottom: 16,
  },
});
