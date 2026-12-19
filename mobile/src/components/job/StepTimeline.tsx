import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Building2, Check, Droplets, Flag, MapPin, Pencil, Truck, Waves } from 'lucide-react-native';

import { AppText } from '@/components/ui';
import { JobStep, OperatorJob } from '@/api/types';
import { STEP_LABELS, getNextStep, stepsFor } from '@/features/steps';
import { formatTimeInZone } from '@/lib/dates';
import { useTheme } from '@/theme';
import { fontFamilies } from '@/theme/typography';

export interface StepTimelineProps {
  job: OperatorJob;
  /** Edit one step's time (before the operator is on site). */
  onEditStep?: (step: JobStep) => void;
  /** One "Edit times" link for every step (on site). */
  onEditAll?: () => void;
}

const NODE = 38;

const SHORT_LABEL: Record<JobStep, string> = {
  arrived_shop: 'Shop',
  departed_shop: 'Depart',
  arrived_site: 'Site',
  started_pumping: 'Pump',
  finished_pumping: 'Clean',
  departed_site: 'Done',
};

const STEP_ICON: Record<JobStep, typeof Building2> = {
  arrived_shop: Building2,
  departed_shop: Truck,
  arrived_site: MapPin,
  started_pumping: Waves,
  finished_pumping: Droplets,
  departed_site: Flag,
};

const ActiveNode: React.FC<{ Icon: typeof Building2 }> = ({ Icon }) => {
  const { colors, radius } = useTheme();
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.ease) }), -1);
  }, [pulse]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.32 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 0.45 }],
  }));

  return (
    <View style={styles.nodeBox}>
      <Animated.View
        style={[
          styles.halo,
          { backgroundColor: colors.primary, borderRadius: radius.full },
          haloStyle,
        ]}
      />
      <View
        style={[
          styles.node,
          {
            backgroundColor: colors.primarySoft,
            borderColor: colors.primary,
            borderRadius: radius.full,
          },
        ]}
      >
        <Icon size={17} color={colors.primary} strokeWidth={2.2} />
      </View>
    </View>
  );
};

/**
 * Horizontal milestone track (Shop → Depart → Site → Pump → Clean → Done; a job that comes straight
 * from the one before starts at Site) with circular icon nodes, a filled progress rail, and
 * completed timestamps underneath.
 */
export const StepTimeline: React.FC<StepTimelineProps> = ({ job, onEditStep, onEditAll }) => {
  const { colors, radius } = useTheme();
  const started = !!job.acknowledgedAt;
  const sequence = stepsFor(job);
  const currentStep = started ? getNextStep(job) ?? undefined : undefined;
  const doneCount = sequence.filter((s) => !!job.steps[s]).length;
  const activeNumber = currentStep ? sequence.indexOf(currentStep) + 1 : doneCount;
  const statusPill = !currentStep && job.steps.departed_site
    ? 'Completed'
    : started
    ? `Step ${activeNumber} of ${sequence.length}`
    : 'Not started';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.xl,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View
          style={[
            styles.pill,
            {
              backgroundColor: started ? colors.primarySoft : colors.surfaceMuted,
              borderRadius: radius.full,
            },
          ]}
        >
          <AppText
            variant="small"
            tone={started ? 'primary' : 'muted'}
            style={styles.pillText}
          >
            {statusPill}
          </AppText>
        </View>

        {onEditAll && doneCount > 0 ? (
          <Pressable
            onPress={onEditAll}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.editAllBtn}
            accessibilityRole="button"
            accessibilityLabel="Edit times"
          >
            <Pencil size={13} color={colors.link} strokeWidth={2.2} />
            <AppText variant="small" tone="link" style={styles.editAllText}>
              Edit times
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.trackRow}>
        {sequence.map((step, index) => {
          const at = job.steps[step];
          const isDone = !!at;
          const isCurrent = step === currentStep;
          const Icon = STEP_ICON[step];
          const prevDone = index > 0 && !!job.steps[sequence[index - 1]];
          const nextDone =
            index < sequence.length - 1 &&
            (!!job.steps[sequence[index + 1]] || sequence[index + 1] === currentStep);
          const canEditStep = isDone && !!onEditStep && !onEditAll;

          const node = isCurrent ? (
            <ActiveNode Icon={Icon} />
          ) : (
            <View style={styles.nodeBox}>
              <View
                style={[
                  styles.node,
                  {
                    borderRadius: radius.full,
                    backgroundColor: isDone ? colors.primary : colors.surfaceMuted,
                    borderColor: isDone ? colors.primary : colors.border,
                  },
                ]}
              >
                {isDone ? (
                  <Check size={17} color={colors.primaryForeground} strokeWidth={2.8} />
                ) : (
                  <Icon size={16} color={colors.mutedForeground} strokeWidth={1.9} />
                )}
              </View>
            </View>
          );

          const columnBody = (
            <>
              <View style={styles.railSlot}>
                {/* Left half of connecting bar */}
                {index > 0 ? (
                  <View
                    style={[
                      styles.connectorLeft,
                      { backgroundColor: prevDone ? colors.primary : colors.border },
                    ]}
                  />
                ) : null}
                {/* Right half of connecting bar */}
                {index < sequence.length - 1 ? (
                  <View
                    style={[
                      styles.connectorRight,
                      { backgroundColor: isDone && nextDone ? colors.primary : colors.border },
                    ]}
                  />
                ) : null}
                {node}
              </View>

              <AppText
                variant="small"
                numberOfLines={1}
                style={[
                  styles.stepLabel,
                  {
                    color: isCurrent || isDone ? colors.heading : colors.mutedForeground,
                    fontFamily: isCurrent ? fontFamilies.bold : fontFamilies.semibold,
                  },
                ]}
              >
                {SHORT_LABEL[step]}
              </AppText>

              {isDone && at ? (
                <AppText
                  variant="small"
                  numberOfLines={1}
                  style={[
                    styles.timeText,
                    { color: canEditStep ? colors.link : colors.mutedForeground },
                  ]}
                >
                  {formatTimeInZone(at, job.timezone)}
                </AppText>
              ) : null}
            </>
          );

          if (canEditStep) {
            return (
              <Pressable
                key={step}
                onPress={() => onEditStep(step)}
                style={styles.stepCol}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${STEP_LABELS[step].completed} time`}
              >
                {columnBody}
              </Pressable>
            );
          }

          return (
            <View key={step} style={styles.stepCol}>
              {columnBody}
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pill: {
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  pillText: {
    fontFamily: fontFamilies.semibold,
  },
  editAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  editAllText: {
    fontFamily: fontFamilies.semibold,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  stepCol: {
    flex: 1,
    alignItems: 'center',
  },
  railSlot: {
    width: '100%',
    height: NODE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectorLeft: {
    position: 'absolute',
    left: 0,
    right: '50%',
    height: 3,
    top: (NODE - 3) / 2,
  },
  connectorRight: {
    position: 'absolute',
    left: '50%',
    right: 0,
    height: 3,
    top: (NODE - 3) / 2,
  },
  nodeBox: {
    width: NODE,
    height: NODE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: NODE,
    height: NODE,
  },
  node: {
    width: NODE,
    height: NODE,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: {
    marginTop: 7,
    fontSize: 13,
    textAlign: 'center',
  },
  timeText: {
    marginTop: 2,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
});
