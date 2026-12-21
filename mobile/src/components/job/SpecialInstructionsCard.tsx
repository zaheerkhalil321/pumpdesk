import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AlertTriangle, Compass, Zap } from 'lucide-react-native';

import { AppText, Checkbox } from '@/components/ui';
import { OperatorJob } from '@/api/types';
import {
  SPECIAL_INSTRUCTIONS_HINT,
  formatEquipmentQuantity,
  specialInstructionLines,
  splitNotes,
} from '@/features/special-instructions';
import { useSpecialInstructionsRead } from '@/hooks/useSpecialInstructionsRead';
import { useTheme } from '@/theme';

export const SPECIAL_INSTRUCTIONS_CHECK_LABEL = 'I have read the special instructions for this job';

export interface SpecialInstructionsCardProps {
  job: OperatorJob;
  /** Compact: smaller text for the Jobs list card. Never clipped: the operator ticks that they read it all. */
  compact?: boolean;
}

/**
 * Power lines, unfold side, jobsite notes and equipment & supplies for the operator, with the
 * "I have read" box that unlocks Acknowledge (hidden once the job is acknowledged, started or done). Renders nothing
 * when the job has none of them.
 *
 * Layout: an amber title bar, then the safety flags as tags, the notes as one point per sentence, and
 * the equipment as a list with quantities on the right.
 */
export const SpecialInstructionsCard: React.FC<SpecialInstructionsCardProps> = ({
  job,
  compact = false,
}) => {
  const { colors, radius, iconSizes, typography } = useTheme();
  const { required, checked, setChecked, asksToRead } = useSpecialInstructionsRead(job);
  if (!required) return null;

  const lines = specialInstructionLines(job);
  const notes = splitNotes(job.notesForOperator);
  const textVariant = compact ? 'small' : 'body';
  const strongVariant = compact ? 'small' : 'bodyStrong';
  // The bullet sits in a box one text line tall, so it centres on each point's first line.
  const bulletRow = { height: typography[textVariant].lineHeight };
  const hasFlags = job.powerLines || Boolean(job.unfoldSide);

  return (
    <View style={compact ? styles.outerCompact : undefined}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.warning, borderColor: colors.warning, borderRadius: radius.lg },
        ]}
        accessibilityRole="summary"
        accessibilityLabel={`Special instructions: ${lines.map((l) => l.text).join('. ')}`}
      >
        <View style={[styles.titleBar, { backgroundColor: colors.warning }]}>
          <AlertTriangle size={iconSizes.sm} color={colors.navyForeground} strokeWidth={iconSizes.strokeWidth} />
          <AppText variant="overline" tone="navyForeground" style={styles.titleText}>
            Special instructions
          </AppText>
        </View>

        <View
          style={[
            styles.body,
            compact ? styles.bodyCompact : styles.bodyFull,
            { backgroundColor: colors.warningSoft },
          ]}
        >
          {hasFlags ? (
            <View style={styles.flags}>
              {job.powerLines ? (
                <View
                  style={[
                    styles.tag,
                    { backgroundColor: colors.dangerSoft, borderColor: colors.danger, borderRadius: radius.full },
                  ]}
                >
                  <Zap size={iconSizes.sm} color={colors.danger} strokeWidth={iconSizes.strokeWidth} />
                  <AppText variant={strongVariant} tone="danger">
                    Power lines
                  </AppText>
                </View>
              ) : null}
              {job.unfoldSide ? (
                <View
                  style={[
                    styles.tag,
                    { backgroundColor: colors.surface, borderColor: colors.warning, borderRadius: radius.full },
                  ]}
                >
                  <Compass size={iconSizes.sm} color={colors.warning} strokeWidth={iconSizes.strokeWidth} />
                  <AppText variant={strongVariant} tone="heading">
                    Unfold: {job.unfoldSide}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}

          {notes.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="overline" tone="warning">
                Jobsite notes
              </AppText>
              {notes.map((note, i) => (
                <View key={`${i}-${note}`} style={styles.point}>
                  <View style={[styles.bulletSlot, bulletRow]}>
                    <View style={[styles.bullet, { backgroundColor: colors.warning }]} />
                  </View>
                  <AppText variant={textVariant} tone="heading" style={styles.flex}>
                    {note}
                  </AppText>
                </View>
              ))}
            </View>
          ) : null}

          {job.equipment.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="overline" tone="warning">
                Equipment & supplies
              </AppText>
              <View
                style={[
                  styles.list,
                  { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.md },
                ]}
              >
                {job.equipment.map((item, i) => (
                  <View
                    key={`${i}-${item.name}`}
                    style={[
                      styles.listRow,
                      i > 0 ? { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth } : null,
                    ]}
                  >
                    <AppText variant={textVariant} tone="heading" style={styles.flex}>
                      {item.name}
                    </AppText>
                    <AppText variant={strongVariant} tone="heading">
                      {formatEquipmentQuantity(item)}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </View>
      {/* Once the job is acknowledged, started or done, only the instructions stay. */}
      {asksToRead ? (
        <Checkbox label={SPECIAL_INSTRUCTIONS_CHECK_LABEL} checked={checked} onToggle={setChecked} />
      ) : null}
    </View>
  );
};

/** The short hint shown under a disabled Acknowledge button. */
export const SpecialInstructionsHint: React.FC = () => (
  <AppText variant="small" tone="muted" style={styles.hint}>
    {SPECIAL_INSTRUCTIONS_HINT}
  </AppText>
);

const styles = StyleSheet.create({
  outerCompact: {
    marginTop: 12,
  },
  card: {
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  titleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  titleText: {
    flex: 1,
  },
  body: {
    gap: 16,
  },
  bodyFull: {
    paddingHorizontal: 10,
    paddingVertical: 14,
  },
  bodyCompact: {
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  flags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  section: {
    gap: 8,
  },
  point: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bulletSlot: {
    width: 8,
    justifyContent: 'center',
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  flex: {
    flex: 1,
  },
  list: {
    borderWidth: 1,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  hint: {
    textAlign: 'center',
    marginTop: 8,
  },
});
