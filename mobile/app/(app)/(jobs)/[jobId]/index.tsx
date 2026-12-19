import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { Droplets, Truck, Waves } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import {
  Screen,
  NavyHeader,
  AppText,
  Badge,
  Button,
  MetaPair,
  ListRow,
  useTopAlert,
  OptionSheet,
} from '@/components/ui';
import { TimePickerSheet } from '@/components/job/TimePickerSheet';
import { JobLoadFailed } from '@/components/job/JobLoadFailed';
import { useJobUpdatedNotice } from '@/hooks/useJobUpdatedNotice';
import { EditTimesSheet } from '@/components/job/EditTimesSheet';
import { JobProgressHero } from '@/components/job/JobProgressHero';
import { ActiveStepCard } from '@/components/job/ActiveStepCard';
import { StepTimeline } from '@/components/job/StepTimeline';
import { WorkTicketCard } from '@/components/job/WorkTicketCard';
import { NextStopCard } from '@/components/job/NextStopCard';
import { SpecialInstructionsCard } from '@/components/job/SpecialInstructionsCard';
import { AcknowledgeJobButton } from '@/components/job/AcknowledgeJobButton';
import {
  useJob,
  useTodayJobs,
  useAcknowledgeJob,
  useRecordJobStep,
  useUndoJobStep,
  useEditStepTime,
} from '@/hooks/useJobs';
import { useTicket } from '@/hooks/useTicket';
import { useOnline } from '@/hooks/useOnline';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { OfflineBar } from '@/components/ui/OfflineBar';
import {
  getJobProgressState,
  getJobBadgeInfo,
  getNextStep,
  isOnSiteState,
  stepsFor,
  STEP_LABELS,
  validateStepTimeEdit,
} from '@/features/steps';
import { useOpenMaps } from '@/hooks/useOpenMaps';
import { formatTimeInZone } from '@/lib/dates';
import { JobStep } from '@/api/types';
import type { BadgeTone } from '@/components/ui/Badge';
import { useTheme } from '@/theme';

export default function JobScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const router = useRouter();
  const collapsingHeader = useCollapsingHeader();
  // A job opened from a text link has no Jobs list under it, so Back goes to the list instead.
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace('/(app)/(jobs)');
  const { colors, iconSizes } = useTheme();

  const {
    data: job,
    isLoading,
    isError: jobError,
    error: jobLoadError,
    isFetchedAfterMount: jobIsFresh,
    dataUpdatedAt: jobUpdatedAt,
    refetch: refetchJob,
  } = useJob(jobId);
  const {
    isError: ticketError,
    dataUpdatedAt: ticketUpdatedAt,
    refetch: refetchTicket,
  } = useTicket(jobId);
  const { data: todayJobs = [] } = useTodayJobs();
  const wasUpdated = useJobUpdatedNotice(job, jobIsFresh);
  const isOnline = useOnline();
  const [pulling, setPulling] = useState(false);

  useRefetchOnFocus(() => {
    void refetchJob();
    void refetchTicket();
  });

  const handleRefresh = async () => {
    setPulling(true);
    try {
      await Promise.all([refetchJob(), refetchTicket()]);
    } finally {
      setPulling(false);
    }
  };

  const acknowledgeMutation = useAcknowledgeJob();
  const recordStepMutation = useRecordJobStep();
  const undoStepMutation = useUndoJobStep();
  const editTimeMutation = useEditStepTime();
  const { showAlert } = useTopAlert();

  // Time editing modal state
  const { navigate, sheet: mapsSheet } = useOpenMaps();
  const [editingStep, setEditingStep] = useState<JobStep | null>(null);
  const [editError, setEditError] = useState<string | undefined>();
  const [editTimesOpen, setEditTimesOpen] = useState(false);

  if (isLoading || !job) {
    return (
      <View style={styles.loadingContainer}>
        <NavyHeader backLabel="Jobs" onBack={goBack} />
        <Screen padded>
          {jobError ? (
            <JobLoadFailed error={jobLoadError} onRetry={() => void refetchJob()} />
          ) : (
            <AppText
              variant="body"
              tone="muted"
              style={{ marginTop: 24, textAlign: 'center' }}
            >
              Loading job details...
            </AppText>
          )}
        </Screen>
      </View>
    );
  }

  const progressState = getJobProgressState(job);
  const badgeInfo = getJobBadgeInfo(job);
  const jobTitle = job.jobName || job.customerName;
  const siteAddress = job.site.label;
  const pumpLabel = job.pump
    ? `${job.pump.unit} · ${job.pump.label}`
    : 'Standard';

  // Find next job today (if any) after departing site
  const nextJobToday = [...todayJobs]
    .sort(
      (a, b) =>
        new Date(a.pourStartsAt).getTime() - new Date(b.pourStartsAt).getTime(),
    )
    .find((j) => j.id !== job.id && !j.steps.departed_site && !j.isCancelled);

  // Actions
  const handleAcknowledge = async () => {
    const nowIso = new Date().toISOString();
    await acknowledgeMutation.mutateAsync({ jobId: job.id, at: nowIso });
    showAlert('Dispatch can see you received it');
  };

  const handleRecordStep = async (step: JobStep) => {
    const nowIso = new Date().toISOString();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    await recordStepMutation.mutateAsync({ jobId: job.id, step, at: nowIso });
    const label = STEP_LABELS[step].completed;
    const timeStr = formatTimeInZone(nowIso, job.timezone);
    showAlert(label, {
      message: timeStr,
      action: { label: 'Undo', onPress: () => handleUndo(step) },
    });
  };

  const handleUndo = async (step: JobStep) => {
    await undoStepMutation.mutateAsync({ jobId: job.id, step });
  };

  const handleSaveEditedTime = async (newIso: string) => {
    if (!editingStep) return;
    const validation = validateStepTimeEdit(job, editingStep, newIso);
    if (!validation.valid) {
      setEditError(validation.error);
      return;
    }
    await editTimeMutation.mutateAsync({
      jobId: job.id,
      step: editingStep,
      at: newIso,
    });
    setEditingStep(null);
    setEditError(undefined);
  };

  // Header details. Leave-by (when driving from the shop), on-site and pour time all show before and after the job is acknowledged
  // (the on-site time is left out when dispatch set none). Once on site only the pump remains.
  const renderMetaPair = () => {
    if (progressState === 'departed_site') return null; // the check line below replaces the details

    const pourTime = formatTimeInZone(job.pourStartsAt, job.timezone);
    const onSiteTime = job.onSiteBy
      ? formatTimeInZone(job.onSiteBy, job.timezone)
      : null;
    const leaveTime =
      job.onSiteBy && job.leaveBy
        ? formatTimeInZone(job.leaveBy, job.timezone)
        : null;
    const pumpItem = { label: 'Pump', value: pumpLabel };

    if (isOnSiteState(progressState)) {
      return <MetaPair left={pumpItem} style={styles.metaPair} />;
    }

    if (onSiteTime && leaveTime) {
      return (
        <View style={styles.metaStack}>
          <MetaPair
            left={{ label: 'Leave by', value: leaveTime }}
            right={{ label: 'On site by', value: onSiteTime }}
            style={styles.metaPair}
          />
          <MetaPair
            left={{ label: 'Pour starts', value: pourTime }}
            right={pumpItem}
            style={styles.metaPair}
          />
        </View>
      );
    }

    if (onSiteTime) {
      return (
        <View style={styles.metaStack}>
          <MetaPair
            left={{ label: 'On site by', value: onSiteTime }}
            right={{ label: 'Pour starts', value: pourTime }}
            style={styles.metaPair}
          />
          <MetaPair left={pumpItem} style={styles.metaPair} />
        </View>
      );
    }

    return (
      <MetaPair
        left={{ label: 'Pour starts', value: pourTime }}
        right={pumpItem}
        style={styles.metaPair}
      />
    );
  };

  // Steps already done, in order. Once on site, one "Edit times" link replaces the per-row "Edit".
  const doneSteps = stepsFor(job).filter((step) => !!job.steps[step]);
  const isOnSite = isOnSiteState(progressState);
  // On site, the next pumping step to tap, if any: Start pumping, then Finish pumping.
  const nextStep = getNextStep(job);
  const pumpingStep = nextStep === 'started_pumping' || nextStep === 'finished_pumping' ? nextStep : null;
  // A job the crew drives to straight from the one before has no shop stop.
  const skipsShop = job.fromPreviousJob;

  // Work ticket button copy & badge
  const isTicketSubmitted = job.ticketStatus === 'submitted';
  const isAfterSiteDeparture = !!job.steps.departed_site;
  const ticketBadgeLabel = isTicketSubmitted
    ? 'Submitted'
    : isAfterSiteDeparture
      ? 'Needs submission'
      : 'In progress';
  const ticketBadgeTone: BadgeTone = isTicketSubmitted
    ? 'primary'
    : isAfterSiteDeparture
      ? 'warning'
      : 'primary';

  const ticketButtonLabel = isTicketSubmitted
    ? 'View work ticket'
    : isAfterSiteDeparture
      ? 'Finish & submit ticket'
      : job.ticketStatus === 'draft'
        ? 'Continue work ticket'
        : 'Complete work ticket';

  return (
    <View style={styles.root}>
      <NavyHeader
        {...collapsingHeader.header}
        backLabel="Jobs"
        onBack={goBack}
        heading={jobTitle}
        subheading={siteAddress}
        badge={
          <JobProgressHero
            job={job}
            badge={
              badgeInfo ? (
                <Badge label={badgeInfo.label} tone={badgeInfo.tone} />
              ) : null
            }
          />
        }
      />

      <Screen
        scroll
        padded
        headerBackground="navy"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            // The navy header sits over the top of the page; show the spinner just below it.
            progressViewOffset={collapsingHeader.screen.contentInsetTop}
          />
        }
        {...collapsingHeader.screen}
      >
        <OfflineBar
          isOnline={isOnline}
          fetchFailed={jobError || ticketError}
          dataUpdatedAt={Math.max(jobUpdatedAt, ticketUpdatedAt)}
          timezone={job.timezone}
        />
        {/* Cancelled Banner */}
        {job.isCancelled ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.danger,
              },
            ]}
          >
            <AppText variant="bodyStrong" tone="danger">
              Dispatch cancelled this job
            </AppText>
          </View>
        ) : null}

        {/* Updated Banner */}
        {wasUpdated ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
              },
            ]}
          >
            <AppText variant="bodyStrong" tone="warning">
              Dispatch updated this job
            </AppText>
          </View>
        ) : null}

        {/* Top Header Information */}
        <View style={styles.topInfo}>{renderMetaPair()}</View>

        {/* Power lines, unfold side, jobsite instructions, equipment: read before acknowledging */}
        <SpecialInstructionsCard job={job} />

        {/* Milestone track (Shop → Depart → Site → Pump → Clean → Done) */}
        <View style={styles.stepsCardWrapper}>
          <StepTimeline
            job={job}
            onEditAll={isOnSite ? () => setEditTimesOpen(true) : undefined}
            onEditStep={
              !isOnSite && progressState !== 'departed_site'
                ? (step) => {
                    setEditingStep(step);
                    setEditError(undefined);
                  }
                : undefined
            }
          />
        </View>

        {/* Active Step Hero Card (Arrive at shop / Leave the shop / Arrive at job site) */}
        {!job.isCancelled && progressState === 'acknowledged' && !skipsShop ? (
          <View style={styles.activeStepWrapper}>
            <ActiveStepCard
              title="Arrive at shop"
              locationTitle={job.shop.name || job.shop.label}
              locationSubtitle={
                job.shop.name
                  ? [job.shop.street, job.shop.town]
                      .filter(Boolean)
                      .join(', ') || null
                  : null
              }
              actionLabel="Arrived at shop"
              actionLoading={recordStepMutation.isPending}
              onAction={() => handleRecordStep('arrived_shop')}
              onNavigate={() => navigate(job.shop)}
            />
          </View>
        ) : !job.isCancelled && progressState === 'arrived_shop' ? (
          <View style={styles.activeStepWrapper}>
            <ActiveStepCard
              title="Leave the shop"
              locationTitle="Load up and head to job site"
              locationSubtitle={job.site.label}
              actionLabel="Depart shop"
              actionLoading={recordStepMutation.isPending}
              onAction={() => handleRecordStep('departed_shop')}
              onNavigate={() => navigate(job.site)}
            />
          </View>
        ) : !job.isCancelled &&
          (progressState === 'departed_shop' || (progressState === 'acknowledged' && skipsShop)) ? (
          <View style={styles.activeStepWrapper}>
            <ActiveStepCard
              title="Arrive at job site"
              locationTitle={job.customerName}
              locationSubtitle={job.site.label}
              actionLabel="Arrived at job site"
              actionLoading={recordStepMutation.isPending}
              onAction={() => handleRecordStep('arrived_site')}
              onNavigate={() => navigate(job.site)}
            />
          </View>
        ) : null}

        {/* Main Step Action Buttons (Acknowledge / On-site / Completed) */}
        {!job.isCancelled &&
        (progressState === 'not_acknowledged' || isOnSite || progressState === 'departed_site') ? (
          <View style={styles.actionsSection}>
            {progressState === 'not_acknowledged' ? (
              <AcknowledgeJobButton
                job={job}
                loading={acknowledgeMutation.isPending}
                onAcknowledge={handleAcknowledge}
              />
            ) : isOnSite ? (
              <View style={styles.buttonStack}>
                {/* Start pumping, then Finish pumping: dispatch sees the crew pumping on the schedule */}
                {pumpingStep ? (
                  <Button
                    label={STEP_LABELS[pumpingStep].action}
                    size="lg"
                    leftIcon={
                      pumpingStep === 'started_pumping' ? (
                        <Waves size={iconSizes.sm} color={colors.primaryForeground} />
                      ) : (
                        <Droplets size={iconSizes.sm} color={colors.primaryForeground} />
                      )
                    }
                    loading={recordStepMutation.isPending}
                    onPress={() => handleRecordStep(pumpingStep)}
                  />
                ) : null}

                <WorkTicketCard
                  statusLabel={ticketBadgeLabel}
                  statusTone={ticketBadgeTone}
                  buttonLabel={ticketButtonLabel}
                  submitted={isTicketSubmitted}
                  secondary={!!pumpingStep}
                  onPress={() =>
                    router.push(`/(app)/(jobs)/${job.id}/ticket` as any)
                  }
                />

                {/* Depart job site button */}
                <Button
                  label="Depart job site"
                  variant="outline"
                  outlineTone="link"
                  size="lg"
                  leftIcon={<Truck size={iconSizes.sm} color={colors.link} />}
                  loading={recordStepMutation.isPending}
                  onPress={() => handleRecordStep('departed_site')}
                />
              </View>
            ) : progressState === 'departed_site' ? (
              <View style={styles.buttonStack}>
                <WorkTicketCard
                  statusLabel={ticketBadgeLabel}
                  statusTone={ticketBadgeTone}
                  buttonLabel={ticketButtonLabel}
                  submitted={isTicketSubmitted}
                  onPress={() =>
                    router.push(`/(app)/(jobs)/${job.id}/ticket` as any)
                  }
                />

                <NextStopCard
                  nextJob={nextJobToday ?? null}
                  shop={job.shop}
                  onGoToNextJob={() =>
                    nextJobToday &&
                    router.replace(`/(app)/(jobs)/${nextJobToday.id}` as any)
                  }
                  onNavigateToShop={() => navigate(job.shop)}
                />

                <TouchableOpacity
                  onPress={() => router.replace('/(app)/(jobs)')}
                  style={styles.backToTodayLink}
                  accessibilityRole="button"
                  accessibilityLabel="Back to Today"
                >
                  <AppText variant="body" tone="link">
                    Back to Today
                  </AppText>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Bottom List Rows */}
        <View style={styles.listRowsContainer}>
          <View style={[styles.plainRows, { borderTopColor: colors.border }]}>
            {!isOnSite && progressState !== 'departed_site' ? (
              <ListRow
                label="Work ticket"
                value={
                  isTicketSubmitted
                    ? 'Submitted'
                    : job.ticketStatus === 'draft'
                      ? 'Draft saved'
                      : undefined
                }
                onPress={() =>
                  router.push(`/(app)/(jobs)/${job.id}/ticket` as any)
                }
              />
            ) : null}
            <ListRow
              label="Customer & details"
              onPress={() =>
                router.push(`/(app)/(jobs)/${job.id}/details` as any)
              }
            />
          </View>
        </View>
      </Screen>

      <OptionSheet {...mapsSheet} />

      {/* Edit times list (on site) */}
      <EditTimesSheet
        visible={editTimesOpen}
        items={doneSteps.map((step) => ({
          key: step,
          label: STEP_LABELS[step].completed,
          time: formatTimeInZone(job.steps[step] as string, job.timezone),
        }))}
        onSelect={(key) => {
          setEditTimesOpen(false);
          setEditingStep(key as JobStep);
          setEditError(undefined);
        }}
        onClose={() => setEditTimesOpen(false)}
      />

      {/* Time Picker Modal */}
      {editingStep ? (
        <TimePickerSheet
          visible={!!editingStep}
          title={STEP_LABELS[editingStep].completed}
          initialTime={job.steps[editingStep]}
          timeZone={job.timezone}
          error={editError}
          onSave={handleSaveEditedTime}
          onClose={() => {
            setEditingStep(null);
            setEditError(undefined);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 20,
  },
  root: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
  },
  banner: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 12,
    marginBottom: 8,
  },
  topInfo: {
    marginTop: 16,
    marginBottom: 16,
  },
  titleRow: {
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  title: {
    marginBottom: 8,
  },
  address: {
    lineHeight: 22,
    marginBottom: 16,
  },
  metaPair: {
    marginTop: 4,
  },
  metaStack: {
    gap: 12,
  },
  activeStepWrapper: {
    marginBottom: 20,
  },
  stepsCardWrapper: {
    marginTop: 14,
    marginBottom: 14,
  },
  actionsSection: {
    marginBottom: 24,
  },
  buttonStack: {
    gap: 14,
  },
  ticketCard: {
    padding: 14,
  },
  ticketCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketCardSub: {
    marginVertical: 8,
  },
  nextStopCard: {
    padding: 14,
  },
  nextStopOverline: {
    marginBottom: 4,
  },
  backToTodayLink: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  plainRows: {
    borderTopWidth: 1,
  },
  listRowsContainer: {
    marginBottom: 32,
  },
});
