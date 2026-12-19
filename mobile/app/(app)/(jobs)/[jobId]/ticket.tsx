import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Image, ScrollView, LayoutChangeEvent, RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { hasHoseOrPipe } from '@/features/special-instructions';
import {
  Screen,
  NavyHeader,
  AppText,
  Badge,
  Card,
  ListRow,
  NumberField,
  TextArea,
  useTopAlert,
  Button,
} from '@/components/ui';
import { TimePickerSheet } from '@/components/job/TimePickerSheet';
import { PaymentSection } from '@/components/job/PaymentSection';
import { outbox } from '@/api';
import { useJob } from '@/hooks/useJobs';
import { useTicket, useSaveTicket, useSubmitTicket } from '@/hooks/useTicket';
import { useOnline } from '@/hooks/useOnline';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { OfflineBar } from '@/components/ui/OfflineBar';
import { MAX_COMMENTS, submitSchemaFor } from '@/features/ticket-schema';
import { formatTimeInZone, unsetTicketTime } from '@/lib/dates';
import { useTheme } from '@/theme';
import { SectionTitle } from '@/components/ticket/SectionTitle';
import { CircleCheck, Clock, Droplets, Cable, MessageSquare, PenLine } from 'lucide-react-native';
import { WorkTicketDraft, OperatorJob, TicketPaymentMethod } from '@/api/types';

type TicketSection = 'times' | 'yards' | 'hose' | 'payment' | 'signature';
const SECTION_ORDER: TicketSection[] = ['times', 'yards', 'hose', 'payment', 'signature'];
/** The section each checked field is in. */
const FIELD_SECTION: Record<string, TicketSection> = {
  arrivedOnSiteAt: 'times',
  startedPourAt: 'times',
  finishedPourAt: 'times',
  departedSiteAt: 'times',
  yardsPumped: 'yards',
  hose3inFt: 'hose',
  hose4inFt: 'hose',
  paymentAmount: 'payment',
  checkNumber: 'payment',
  checkPhotoUri: 'payment',
  checkPhotoPath: 'payment',
  signaturePng: 'signature',
};

/** Minutes on site after the pour ends: washout and pack-up. */
const MINUTES_AFTER_POUR = 30;

/** Departed site, filled in for the operator: 30 minutes after the finished pour time. */
function departAfterPour(finishedPourIso: string): string {
  return new Date(new Date(finishedPourIso).getTime() + MINUTES_AFTER_POUR * 60_000).toISOString();
}

interface WorkTicketFormProps {
  job: OperatorJob;
  serverTicket: WorkTicketDraft | null | undefined;
  onRefresh: () => Promise<void>;
  isOnline: boolean;
  fetchFailed: boolean;
  dataUpdatedAt: number;
}

function WorkTicketForm({
  job,
  serverTicket,
  onRefresh,
  isOnline,
  fetchFailed,
  dataUpdatedAt,
}: WorkTicketFormProps) {
  const router = useRouter();
  const collapsingHeader = useCollapsingHeader();
  const { showAlert } = useTopAlert();
  const { colors } = useTheme();
  const [pulling, setPulling] = useState(false);
  const saveMutation = useSaveTicket();
  // `mutate` keeps the same identity between renders; the mutation object does not.
  const saveDraft = saveMutation.mutate;
  const submitMutation = useSubmitTicket();

  // Initialized directly from props - no cascading setState in effect
  const [arrivedOnSite, setArrivedOnSite] = useState<string | null>(
    serverTicket?.arrivedOnSiteAt || job.steps.arrived_site || null
  );
  // Started and finished pour come from the Start / Finish pumping taps, else the scheduled pour
  // time; the operator can still change them.
  const [startedPour, setStartedPour] = useState<string | null>(
    serverTicket?.startedPourAt || job.steps.started_pumping || job.pourStartsAt || null
  );
  const [finishedPour, setFinishedPour] = useState<string | null>(
    serverTicket?.finishedPourAt || job.steps.finished_pumping || null
  );
  // Departed site is 30 minutes after the finished pour time, until the operator changes it.
  const [departedSite, setDepartedSite] = useState<string | null>(
    serverTicket?.departedSiteAt ||
      (serverTicket?.finishedPourAt ? departAfterPour(serverTicket.finishedPourAt) : null) ||
      job.steps.departed_site ||
      null
  );
  const [yardsPumped, setYardsPumped] = useState(
    serverTicket?.yardsPumped != null ? String(serverTicket.yardsPumped) : ''
  );
  const [hose3in, setHose3in] = useState(
    serverTicket?.hose3inFt != null ? String(serverTicket.hose3inFt) : ''
  );
  const [hose4in, setHose4in] = useState(
    serverTicket?.hose4inFt != null ? String(serverTicket.hose4inFt) : ''
  );
  // Extras are no longer asked for on the phone (Jessie); a ticket keeps whatever it already had.
  const [extras] = useState<string[]>(serverTicket?.extras || []);
  const [comments, setComments] = useState(serverTicket?.comments || '');
  const [paymentMethod, setPaymentMethod] = useState<TicketPaymentMethod>(
    serverTicket?.paymentMethod || 'none'
  );
  const [paymentAmount, setPaymentAmount] = useState(
    serverTicket?.paymentAmount != null ? String(serverTicket.paymentAmount) : ''
  );
  const [checkNumber, setCheckNumber] = useState(serverTicket?.checkNumber || '');
  const [checkPhotoUri, setCheckPhotoUri] = useState<string | null>(
    serverTicket?.checkPhotoUri || null
  );
  const [checkPhotoPath, setCheckPhotoPath] = useState<string | null>(
    serverTicket?.checkPhotoPath || null
  );
  // The signature is taken on its own screen, which saves it into the ticket. Read it from the latest
  // ticket every render (not a copy from when this screen opened), so coming back shows it signed and a
  // save or Submit from here never sends the old, empty signature.
  const signerName = serverTicket?.signerName || null;
  const signaturePng = serverTicket?.signaturePng || null;
  // Signed on the server even when the picture itself could not be downloaded.
  const signaturePath = serverTicket?.signaturePath || null;
  const signedAt = serverTicket?.signedAt || null;
  const isSigned = !!((signaturePng || signaturePath) && signerName);

  // Time picker modal state
  const [activeTimeField, setActiveTimeField] = useState<
    'arrivedOnSite' | 'startedPour' | 'finishedPour' | 'departedSite' | null
  >(null);
  const [timePickerError, setTimePickerError] = useState<string | undefined>();
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  // Where each section starts, so Submit can scroll to the first one with an error.
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sectionY = useRef<Partial<Record<TicketSection, number>>>({});

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Once submitted, a late auto-save would only be refused: the ticket is locked. */
  const isSubmittedRef = useRef(false);
  // Submitted without signal: dispatch does not have it yet, but it is turned in and on its way.
  const [isSubmitWaiting] = useState(() =>
    outbox.getQueue().some((item) => item.action === 'submit_ticket' && item.jobId === job.id)
  );
  const isReadOnly = job.ticketStatus === 'submitted' || isSubmitWaiting;

  const buildDraft = useCallback((): WorkTicketDraft => {
    const parsedAmount = paymentAmount ? parseFloat(paymentAmount) : null;
    const validAmount = parsedAmount !== null && Number.isFinite(parsedAmount) ? parsedAmount : null;
    return {
      jobId: job.id,
      arrivedOnSiteAt: arrivedOnSite,
      startedPourAt: startedPour,
      finishedPourAt: finishedPour,
      departedSiteAt: departedSite,
      yardsPumped: yardsPumped ? parseFloat(yardsPumped) : null,
      hose3inFt: hose3in ? parseInt(hose3in, 10) : null,
      hose4inFt: hose4in ? parseInt(hose4in, 10) : null,
      extras,
      comments,
      paymentMethod,
      paymentAmount: paymentMethod === 'none' ? null : validAmount,
      checkNumber: paymentMethod === 'check' ? checkNumber.trim() || null : null,
      checkPhotoUri: paymentMethod === 'check' ? checkPhotoUri : null,
      checkPhotoPath: paymentMethod === 'check' ? checkPhotoPath : null,
      signerName,
      signaturePng,
      signaturePath,
      signedAt,
      updatedAt: new Date().toISOString(),
    };
  }, [
    job.id,
    arrivedOnSite,
    startedPour,
    finishedPour,
    departedSite,
    yardsPumped,
    hose3in,
    hose4in,
    extras,
    comments,
    paymentMethod,
    paymentAmount,
    checkNumber,
    checkPhotoUri,
    checkPhotoPath,
    signerName,
    signaturePng,
    signaturePath,
    signedAt,
  ]);

  // Debounced auto-save (800ms)
  const triggerAutoSave = useCallback(() => {
    if (isReadOnly || !job.id) return;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      if (isSubmittedRef.current) return;
      saveDraft(buildDraft());
    }, 800);
  }, [isReadOnly, job.id, buildDraft, saveDraft]);

  // Skip the first run so opening the form does not save an empty draft.
  const isFirstRunRef = useRef(true);
  useEffect(() => {
    if (isFirstRunRef.current) {
      isFirstRunRef.current = false;
      return;
    }
    triggerAutoSave();
  }, [
    arrivedOnSite,
    startedPour,
    finishedPour,
    departedSite,
    yardsPumped,
    hose3in,
    hose4in,
    extras,
    comments,
    paymentMethod,
    paymentAmount,
    checkNumber,
    checkPhotoUri,
    triggerAutoSave,
  ]);

  /** Drops the waiting auto-save: what follows saves the same (or newer) draft itself. */
  const cancelAutoSave = () => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = null;
  };

  const handleOpenSignature = () => {
    // The signature screen adds the signature to the saved ticket, so save what is on this form first.
    cancelAutoSave();
    saveDraft(buildDraft());
    router.push(`/(app)/(jobs)/${job.id}/signature` as any);
  };

  const handleSaveForLater = () => {
    cancelAutoSave();
    saveMutation.mutate(buildDraft());
    showAlert('Draft saved', { message: 'Finish and submit the ticket any time.' });
    router.back();
  };

  const handleSubmit = async () => {
    setValidationErrors({});

    const draft = buildDraft();

    const result = submitSchemaFor(job.askForSignature).safeParse(draft);
    if (!result.success) {
      const errMap: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        const fieldName = String(issue.path[0]);
        errMap[fieldName] = issue.message;
      });
      setValidationErrors(errMap);
      const first = SECTION_ORDER.find((section) =>
        Object.keys(errMap).some((field) => FIELD_SECTION[field] === section),
      );
      const y = first ? sectionY.current[first] : undefined;
      if (y !== undefined) // The folded header covers the top of the page, so stop just below it.
        scrollRef.current?.scrollTo({ y: Math.max(0, y - collapsingHeader.foldedHeight - 16), animated: true });
      return;
    }

    cancelAutoSave();
    isSubmittedRef.current = true;
    try {
      const outcome = await submitMutation.mutateAsync(draft);
      if (outcome === 'refused') {
        // The reason is already on screen (OutboxRejectionAlerts). Stay here so it can be put right.
        isSubmittedRef.current = false;
        return;
      }
      if (outcome === 'sent') showAlert('Work ticket submitted');
      else showAlert('Work ticket saved', { message: 'It goes to dispatch as soon as you have signal.' });
      setTimeout(() => {
        router.back();
      }, 1200);
    } catch {
      isSubmittedRef.current = false;
      showAlert('Ticket not submitted', { message: 'Something went wrong. Try again.', tone: 'warning' });
    }
  };

  // An error goes away as soon as the operator changes that field.
  const clearError = (...fields: string[]) =>
    setValidationErrors((prev) => {
      if (!fields.some((field) => field in prev)) return prev;
      const next = { ...prev };
      fields.forEach((field) => delete next[field]);
      return next;
    });

  const handleSaveTimeField = (iso: string) => {
    setTimePickerError(undefined);
    if (activeTimeField === 'startedPour') {
      if (finishedPour && new Date(iso) >= new Date(finishedPour)) {
        setTimePickerError('Started pour must be before Finished pour.');
        return;
      }
      setStartedPour(iso);
      clearError('startedPourAt', 'finishedPourAt');
    } else if (activeTimeField === 'finishedPour') {
      if (startedPour && new Date(iso) <= new Date(startedPour)) {
        setTimePickerError('Finished pour must be after Started pour.');
        return;
      }
      setFinishedPour(iso);
      setDepartedSite(departAfterPour(iso));
      clearError('finishedPourAt');
    } else if (activeTimeField === 'arrivedOnSite') {
      setArrivedOnSite(iso);
    } else if (activeTimeField === 'departedSite') {
      setDepartedSite(iso);
    }
    setActiveTimeField(null);
  };

  const badgeText = isReadOnly
    ? 'Submitted'
    : job.steps.departed_site
    ? 'Needs submission'
    : 'Draft saved';
  const badgeTone = isReadOnly ? 'primary' : job.steps.departed_site ? 'warning' : 'neutral';
  const showHose = hasHoseOrPipe(job.equipment) || !!hose3in || !!hose4in;

  return (
    <View style={styles.root}>
      <NavyHeader
        {...collapsingHeader.header}
        backLabel="Job"
        onBack={() => router.back()}
        heading="Work ticket"
        subheading={[job.jobName || job.customerName, job.site.street].filter(Boolean).join(' · ')}
        badge={<Badge label={badgeText} tone={badgeTone} dot={badgeText === 'Needs submission'} />}
      />

      <Screen
        scroll
        padded
        headerBackground="navy"
        keyboardAvoiding
        contentContainerStyle={styles.content}
        scrollRef={scrollRef}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={async () => {
              setPulling(true);
              try {
                await onRefresh();
              } finally {
                setPulling(false);
              }
            }}
            tintColor={colors.primary}
            // The navy header sits over the top of the page; show the spinner just below it.
            progressViewOffset={collapsingHeader.screen.contentInsetTop}
          />
        }
        {...collapsingHeader.screen}
      >
        <OfflineBar
          isOnline={isOnline}
          fetchFailed={fetchFailed}
          dataUpdatedAt={dataUpdatedAt}
          timezone={job.timezone}
        />
        {/* 1. Times Section */}
        <View
          style={styles.section}
          onLayout={(e: LayoutChangeEvent) => {
            sectionY.current.times = e.nativeEvent.layout.y;
          }}
        >
          <SectionTitle title="Times" icon={Clock} />
          <Card tone="default" style={{ padding: 0, overflow: 'hidden' }}>
            <ListRow
              label="Arrived on site"
              value={arrivedOnSite ? formatTimeInZone(arrivedOnSite, job.timezone) : 'Tap to set'}
              onPress={!isReadOnly ? () => setActiveTimeField('arrivedOnSite') : undefined}
            />
            <ListRow
              label="Started pour"
              value={startedPour ? formatTimeInZone(startedPour, job.timezone) : 'Tap to set'}
              onPress={!isReadOnly ? () => setActiveTimeField('startedPour') : undefined}
            />
            <ListRow
              label="Finished pour"
              value={finishedPour ? formatTimeInZone(finishedPour, job.timezone) : 'Tap to set'}
              onPress={!isReadOnly ? () => setActiveTimeField('finishedPour') : undefined}
            />
            <ListRow
              label="Departed site"
              value={departedSite ? formatTimeInZone(departedSite, job.timezone) : 'Tap to set'}
              showDivider={false}
              onPress={!isReadOnly ? () => setActiveTimeField('departedSite') : undefined}
            />
          </Card>
          {validationErrors.startedPourAt ? (
            <AppText variant="small" tone="danger" style={styles.fieldError}>
              {validationErrors.startedPourAt}
            </AppText>
          ) : null}
          {validationErrors.finishedPourAt ? (
            <AppText variant="small" tone="danger" style={styles.fieldError}>
              {validationErrors.finishedPourAt}
            </AppText>
          ) : null}
        </View>

        {/* 2. Yards Pumped Section */}
        <View
          style={styles.section}
          onLayout={(e: LayoutChangeEvent) => {
            sectionY.current.yards = e.nativeEvent.layout.y;
          }}
        >
          <SectionTitle title="Yards pumped" icon={Droplets} />
          <NumberField
            value={yardsPumped}
            onChangeText={(text) => {
              setYardsPumped(text);
              clearError('yardsPumped');
            }}
            suffix="yards"
            allowDecimals
            error={validationErrors.yardsPumped}
          />
        </View>

        {/* 3. Hose Section: only when dispatch put hose or pipe on the order (or hose is already filled in). */}
        {showHose ? (
          <View
            style={styles.section}
            onLayout={(e: LayoutChangeEvent) => {
              sectionY.current.hose = e.nativeEvent.layout.y;
            }}
          >
            <SectionTitle title="Hose" icon={Cable} />
            <Card tone="default" style={styles.hoseCard}>
              <NumberField
                inline
                label="3-inch hose"
                value={hose3in}
                onChangeText={(text) => {
                  setHose3in(text);
                  clearError('hose3inFt');
                }}
                suffix="ft"
                error={validationErrors.hose3inFt}
              />
              <NumberField
                inline
                label="4-inch hose"
                value={hose4in}
                onChangeText={(text) => {
                  setHose4in(text);
                  clearError('hose4inFt');
                }}
                suffix="ft"
                error={validationErrors.hose4inFt}
              />
            </Card>
          </View>
        ) : null}

        {/* 5. Comments Section */}
        <View style={styles.section}>
          <SectionTitle title="Comments" icon={MessageSquare} hint="Only visible to dispatch" />
          <TextArea
            value={comments}
            onChangeText={(text) => setComments(text.slice(0, MAX_COMMENTS))}
            placeholder="Notes for dispatch"
            editable={!isReadOnly}
            accessibilityLabel="Comments"
          />
        </View>

        {/* 6. Payment Collected Section */}
        <View
          style={styles.section}
          onLayout={(e: LayoutChangeEvent) => {
            sectionY.current.payment = e.nativeEvent.layout.y;
          }}
        >
          <PaymentSection
            method={paymentMethod}
            amount={paymentAmount}
            checkNumber={checkNumber}
            checkPhotoUri={checkPhotoUri}
            readOnly={isReadOnly}
            amountError={validationErrors.paymentAmount}
            checkNumberError={validationErrors.checkNumber}
            photoError={validationErrors.checkPhotoUri || validationErrors.checkPhotoPath}
            onChangeMethod={(next) => {
              setPaymentMethod(next);
              if (next !== 'check') {
                setCheckNumber('');
                setCheckPhotoUri(null);
                setCheckPhotoPath(null);
              }
              if (next === 'none') {
                setPaymentAmount('');
              }
              clearError('paymentAmount', 'checkNumber', 'checkPhotoUri', 'checkPhotoPath');
            }}
            onChangeAmount={(text) => {
              setPaymentAmount(text);
              clearError('paymentAmount');
            }}
            onChangeCheckNumber={(text) => {
              setCheckNumber(text);
              clearError('checkNumber');
            }}
            onChangeCheckPhoto={(uri) => {
              setCheckPhotoUri(uri);
              if (!uri) setCheckPhotoPath(null);
              clearError('checkPhotoUri', 'checkPhotoPath');
            }}
          />
        </View>

        {/* 7. Customer Signature Section: only for customers who sign tickets, or a ticket already signed. */}
        {job.askForSignature || signaturePng || signaturePath ? (
        <View
          style={styles.section}
          onLayout={(e) => {
            sectionY.current.signature = e.nativeEvent.layout.y;
          }}
        >
          <SectionTitle
            title="Customer signature"
            icon={PenLine}
            hint={job.askForSignature && !isSigned ? 'Required' : undefined}
          />
          <Card tone="default" style={{ padding: 0, overflow: 'hidden' }}>
            <ListRow
              // A tick once it is signed, so the operator can see at a glance it is done; it can still be redone.
              leftIcon={
                isSigned ? (
                  <CircleCheck size={22} color={colors.success} strokeWidth={2.25} accessibilityLabel="Signed" />
                ) : undefined
              }
              label={isSigned ? `Signed by ${signerName}` : 'Get customer signature'}
              value={signedAt ? formatTimeInZone(signedAt, job.timezone) : undefined}
              onPress={
                !isReadOnly ? handleOpenSignature : undefined
              }
              showDivider={false}
            />
            {signaturePng ? (
              <View style={[styles.signaturePreview, { borderTopColor: colors.border }]}>
                <Image
                  source={{ uri: signaturePng }}
                  style={styles.signatureImage}
                  resizeMode="contain"
                />
              </View>
            ) : null}
          </Card>
          {validationErrors.signaturePng && !isSigned ? (
            <AppText variant="small" tone="danger" style={styles.fieldError}>
              {validationErrors.signaturePng}
            </AppText>
          ) : null}
        </View>
        ) : null}

        {/* Actions at bottom */}
        {!isReadOnly ? (
          <View style={styles.footerActions}>
            <Button
              label="Submit work ticket"
              variant="primary"
              size="lg"
              loading={submitMutation.isPending}
              onPress={handleSubmit}
              style={styles.submitButton}
            />
            <Button
              label="Save for later"
              variant="link"
              onPress={handleSaveForLater}
            />
          </View>
        ) : (
          <View style={styles.submittedBanner}>
            <AppText variant="bodyStrong" tone="primaryText" style={{ textAlign: 'center' }}>
              This work ticket has been submitted and is locked for editing.
            </AppText>
          </View>
        )}
      </Screen>

      {/* Time Picker Modal */}
      {activeTimeField ? (
        <TimePickerSheet
          visible={!!activeTimeField}
          title={
            activeTimeField === 'arrivedOnSite'
              ? 'Arrived on site'
              : activeTimeField === 'startedPour'
              ? 'Started pour'
              : activeTimeField === 'finishedPour'
              ? 'Finished pour'
              : 'Departed site'
          }
          initialTime={
            (activeTimeField === 'arrivedOnSite'
              ? arrivedOnSite
              : activeTimeField === 'startedPour'
              ? startedPour
              : activeTimeField === 'finishedPour'
              ? finishedPour
              : departedSite) ?? unsetTicketTime(job.pourStartsAt, new Date(), job.timezone)
          }
          timeZone={job.timezone}
          error={timePickerError}
          onSave={handleSaveTimeField}
          onClose={() => {
            setActiveTimeField(null);
            setTimePickerError(undefined);
          }}
        />
      ) : null}
    </View>
  );
}

export default function WorkTicketScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const router = useRouter();
  const isOnline = useOnline();
  const {
    data: job,
    isLoading: loadingJob,
    isError: jobError,
    dataUpdatedAt: jobUpdatedAt,
    refetch: refetchJob,
  } = useJob(jobId);
  const {
    data: serverTicket,
    isLoading: loadingTicket,
    isError: ticketError,
    dataUpdatedAt: ticketUpdatedAt,
    refetch: refetchTicket,
  } = useTicket(jobId);

  const refreshAll = useCallback(async () => {
    await Promise.all([refetchJob(), refetchTicket()]);
  }, [refetchJob, refetchTicket]);

  useRefetchOnFocus(refreshAll);

  if (loadingJob || loadingTicket || !job) {
    return (
      <View style={styles.root}>
        <NavyHeader backLabel="Job" title="Work ticket" onBack={() => router.back()} />
        <Screen padded>
          <AppText variant="body" tone="muted" style={{ marginTop: 24, textAlign: 'center' }}>
            Loading work ticket...
          </AppText>
        </Screen>
      </View>
    );
  }

  return (
    <WorkTicketForm
      // The form copies the server ticket once. A submitted ticket can't be typed in, so rebuild it whenever
      // dispatch changes it; a draft keeps its key so a refresh never wipes what the operator is typing.
      key={job.ticketStatus === 'submitted' ? `${job.id}:${serverTicket?.updatedAt ?? ''}` : job.id}
      job={job}
      serverTicket={serverTicket}
      onRefresh={refreshAll}
      isOnline={isOnline}
      fetchFailed={jobError || ticketError}
      dataUpdatedAt={Math.max(jobUpdatedAt, ticketUpdatedAt)}
    />
  );
}

const styles = StyleSheet.create({
  hoseCard: {
    paddingVertical: 12,
    paddingBottom: 4,
  },
  content: {
    paddingTop: 20,
  },
  root: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 16,
  },
  jobTitle: {
    flex: 1,
    marginRight: 8,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    marginBottom: 8,
  },
  fieldError: {
    marginTop: 6,
    marginLeft: 4,
  },
  signaturePreview: {
    padding: 12,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  signatureImage: {
    width: '100%',
    height: 80,
  },
  footerActions: {
    marginTop: 12,
    marginBottom: 40,
  },
  submitButton: {
    marginBottom: 8,
  },
  submittedBanner: {
    marginTop: 20,
    marginBottom: 40,
    padding: 16,
    borderRadius: 12,
  },
});
