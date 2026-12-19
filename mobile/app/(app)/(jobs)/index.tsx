import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  RefreshControl,
  ScrollView,
  // TouchableOpacity, // v2: notification bell is hidden for now
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Calendar } from 'lucide-react-native'; // v2: Bell (notifications) hidden for now
// import * as Haptics from 'expo-haptics';
import {
  Screen,
  AppText,
  SegmentedControl,
  EmptyState,
  ContactDispatchButtons,
  useTopAlert,
} from '@/components/ui';
import { OfflineBar } from '@/components/ui/OfflineBar';
import { JobCard } from '@/components/jobs/JobCard';
import { useAuth } from '@/hooks/useAuth';
import {
  useTodayJobs,
  useUpcomingJobs,
  useAcknowledgeJob,
} from '@/hooks/useJobs';
import { useOnline } from '@/hooks/useOnline';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { formatDateInZone, DEFAULT_TIMEZONE } from '@/lib/dates';
import { useTheme } from '@/theme';
import { useTabBarSpace } from '@/components/ui/TabBar';
import { fontFamilies } from '@/theme/typography';
import { OperatorJob } from '@/api/types';

export default function JobsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors, spacing, radius } = useTheme();
  const tabBarSpace = useTabBarSpace();
  const { operator } = useAuth();
  const isOnline = useOnline();
  const { showAlert } = useTopAlert();

  const [tabIndex, setTabIndex] = useState(0); // 0 = Today, 1 = Upcoming
  const [pulling, setPulling] = useState(false);

  const {
    data: todayJobs = [],
    isLoading: loadingToday,
    isError: todayError,
    dataUpdatedAt: todayUpdatedAt,
    refetch: refetchToday,
  } = useTodayJobs();

  const {
    data: upcomingJobs = [],
    isLoading: loadingUpcoming,
    isError: upcomingError,
    dataUpdatedAt: upcomingUpdatedAt,
    refetch: refetchUpcoming,
  } = useUpcomingJobs();

  useRefetchOnFocus(() => {
    void refetchToday();
    void refetchUpcoming();
  });

  const acknowledgeMutation = useAcknowledgeJob();

  const firstName = operator?.firstName ?? '';
  const operatorTimezone = operator?.timezone ?? DEFAULT_TIMEZONE;
  const todayDateString = formatDateInZone(new Date(), operatorTimezone);

  // v2: notification bell is hidden for now
  // const handleNotifications = () => {
  //   Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  //   showAlert('No new notifications');
  // };

  const handleAcknowledge = async (jobId: string) => {
    try {
      await acknowledgeMutation.mutateAsync({
        jobId,
        at: new Date().toISOString(),
      });
      showAlert('Dispatch can see you received it');
    } catch {
      // handled optimistically
    }
  };

  const handleRefresh = async () => {
    setPulling(true);
    try {
      // Refetches Today and Upcoming (both on screen) once each, and marks every single-job page stale.
      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
    } finally {
      setPulling(false);
    }
  };

  // Categorize today's jobs into completed, next, later cleanly without mutation
  const sortedToday = [...todayJobs].sort(
    (a, b) =>
      new Date(a.pourStartsAt).getTime() - new Date(b.pourStartsAt).getTime(),
  );
  const nextJobIndex = sortedToday.findIndex((j) => !j.steps.departed_site);
  const categorizedTodayJobs = sortedToday.map((job, idx) => {
    if (job.steps.departed_site) {
      return { job, role: 'completed' as const };
    }
    if (idx === nextJobIndex) {
      return { job, role: 'next' as const };
    }
    return { job, role: 'later' as const };
  });

  const completedCount = categorizedTodayJobs.filter(
    (c) => c.role === 'completed',
  ).length;

  // Group upcoming jobs by date heading
  const upcomingByDate: Record<string, OperatorJob[]> = {};
  [...upcomingJobs]
    .sort(
      (a, b) =>
        new Date(a.pourStartsAt).getTime() - new Date(b.pourStartsAt).getTime(),
    )
    .forEach((job) => {
      const dateHeader = formatDateInZone(job.pourStartsAt, job.timezone);
      if (!upcomingByDate[dateHeader]) {
        upcomingByDate[dateHeader] = [];
      }
      upcomingByDate[dateHeader].push(job);
    });

  return (
    <Screen padded={false} bottomInset={false}>
      <OfflineBar
        isOnline={isOnline}
        fetchFailed={tabIndex === 0 ? todayError : upcomingError}
        dataUpdatedAt={tabIndex === 0 ? todayUpdatedAt : upcomingUpdatedAt}
        timezone={operatorTimezone}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: spacing.screenPadding, paddingBottom: tabBarSpace },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            // Only the operator's pull shows the spinner. Background reloads (after a tap, on focus) must not:
            // tying it to isRefetching left it stuck on screen.
            refreshing={pulling}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {/* Top Header */}
        <View style={[styles.headerSection, tabIndex === 1 && styles.headerSectionUpcoming]}>
          <View style={styles.topTitleRow}>
            <AppText style={[styles.title, { color: colors.heading }]}>
              {firstName ? `Hi, ${firstName}` : 'Hi'}
            </AppText>
            {/* v2: notification bell is hidden for now
            <TouchableOpacity
              onPress={handleNotifications}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              style={styles.bellButton}
            >
              <Bell size={24} color={colors.heading} strokeWidth={2} />
            </TouchableOpacity>
            */}
          </View>

          <SegmentedControl
            options={['Today', 'Upcoming']}
            selectedIndex={tabIndex}
            onChange={(idx) => setTabIndex(idx)}
            style={styles.segmented}
          />

          {tabIndex === 0 ? (
            <View style={styles.dateRow}>
              <Calendar
                size={17}
                color={colors.primary}
                strokeWidth={2.2}
                style={styles.calendarIcon}
              />
              <AppText style={[styles.dateText, { color: colors.heading }]}>
                {todayDateString}
              </AppText>
              {categorizedTodayJobs.length > 0 ? (
                <AppText
                  style={[
                    styles.summaryText,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {completedCount} of {categorizedTodayJobs.length} done
                </AppText>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Tab 0: Today */}
        {tabIndex === 0 ? (
          categorizedTodayJobs.length === 0 && !loadingToday ? (
            <EmptyState
              title="No jobs assigned today"
              image={require('@/../assets/images/pump-truck-empty.png')}
            >
              <ContactDispatchButtons />
            </EmptyState>
          ) : (
            <View style={styles.jobList}>
              {categorizedTodayJobs.map(({ job, role }, idx) => (
                <JobCard
                  key={job.id}
                  job={job}
                  role={role}
                  index={idx}
                  onPress={() => router.push(`/(app)/(jobs)/${job.id}` as any)}
                  onAcknowledge={handleAcknowledge}
                  isAcknowledging={acknowledgeMutation.isPending}
                />
              ))}
            </View>
          )
        ) : null}

        {/* Tab 1: Upcoming */}
        {tabIndex === 1 ? (
          Object.keys(upcomingByDate).length === 0 && !loadingUpcoming ? (
            <EmptyState
              title="No more jobs this week"
              subtitle="Dispatched jobs for the rest of the week show here."
              image={require('@/../assets/images/pump-truck-empty.png')}
            >
              <ContactDispatchButtons />
            </EmptyState>
          ) : (
            <View style={styles.upcomingContainer}>
              {Object.entries(upcomingByDate).map(([dateHeading, jobs]) => (
                <View key={dateHeading} style={styles.dateGroup}>
                  <View style={styles.dateGroupHeading}>
                    <View style={styles.dateGroupLeft}>
                      <Calendar
                        size={17}
                        color={colors.primary}
                        strokeWidth={2.2}
                      />
                      <AppText
                        numberOfLines={1}
                        style={[
                          styles.dateGroupLabel,
                          { color: colors.heading },
                        ]}
                      >
                        {dateHeading}
                      </AppText>
                    </View>
                    <View
                      style={[
                        styles.jobCountPill,
                        {
                          backgroundColor: colors.primarySoft,
                          borderColor: colors.primarySoftBorder,
                          borderRadius: radius.full,
                        },
                      ]}
                    >
                      <AppText
                        variant="small"
                        style={[
                          styles.jobCountText,
                          { color: colors.primaryText },
                        ]}
                      >
                        {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}
                      </AppText>
                    </View>
                  </View>
                  {jobs.map((job, idx) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      role="later"
                      index={idx}
                      onPress={() =>
                        router.push(`/(app)/(jobs)/${job.id}` as any)
                      }
                      onAcknowledge={handleAcknowledge}
                      isAcknowledging={acknowledgeMutation.isPending}
                    />
                  ))}
                </View>
              ))}
            </View>
          )
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingTop: 16,
    paddingBottom: 40,
  },
  headerSection: {
    marginBottom: 16,
  },
  // Upcoming has no date row in the header: each day's heading sits 20 below the tabs, as Today's does.
  headerSectionUpcoming: {
    marginBottom: 4,
  },
  topTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  title: {
    fontFamily: fontFamilies.extrabold,
    fontSize: 28,
    lineHeight: 34,
  },
  bellButton: {
    padding: 6,
    marginRight: -6,
  },
  segmented: {
    marginBottom: 16,
  },
  // The day heading, on Today and on Upcoming: 20 above (tabs' 16 + 4) and 20 below (4 + the header's 16).
  dateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    marginBottom: 4,
  },
  calendarIcon: {
    marginRight: 4,
  },
  dateText: {
    flexGrow: 1,
    flexShrink: 1,
    fontFamily: fontFamilies.bold,
    fontSize: 17.5,
    lineHeight: 22,
  },
  summaryText: {
    fontFamily: fontFamilies.semibold,
    fontSize: 13.5,
  },
  jobList: {
    width: '100%',
  },
  upcomingContainer: {
    width: '100%',
  },
  dateGroup: {
    marginBottom: 24,
  },
  dateGroupHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    // Same as Today: 20 under the heading.
    marginBottom: 20,
  },
  dateGroupLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateGroupLabel: {
    flexShrink: 1,
    fontFamily: fontFamilies.bold,
    fontSize: 17.5,
    lineHeight: 22,
  },
  // The pill is taller than the 22pt heading line; pulled in so the row (and its spacing) matches Today's.
  jobCountPill: {
    borderWidth: 1,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginVertical: -3,
  },
  jobCountText: {
    fontFamily: fontFamilies.semibold,
    fontSize: 12.5,
  },
});
