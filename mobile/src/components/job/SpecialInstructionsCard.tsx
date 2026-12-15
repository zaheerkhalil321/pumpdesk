import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AlertTriangle, ClipboardList, Compass, Package, Zap } from 'lucide-react-native';

import { AppText, Checkbox } from '@/components/ui';
import { OperatorJob } from '@/api/types';
import {
  SPECIAL_INSTRUCTIONS_HINT,
  SpecialInstructionKind,
  specialInstructionLines,
} from '@/features/special-instructions';
import { useSpecialInstructionsRead } from '@/hooks/useSpecialInstructionsRead';
import { useTheme } from '@/theme';

export const SPECIAL_INSTRUCTIONS_CHECK_LABEL = 'I have read the special instructions for this job';

const ICONS: Record<SpecialInstructionKind, typeof Zap> = {
  powerLines: Zap,
  unfold: Compass,
  notes: ClipboardList,
  equipment: Package,
};

export interface SpecialInstructionsCardProps {
  job: OperatorJob;
  /** Compact: smaller text for the Jobs list card. Never clipped: the operator ticks that they read it all. */
  compact?: boolean;
}

/**
 * Power lines, unfold side, jobsite instructions and equipment & supplies for the operator, with
 * the "I have read" box that unlocks Acknowledge. Renders nothing when the job has none of them.
 */
export const SpecialInstructionsCard: React.FC<SpecialInstructionsCardProps> = ({
  job,
  compact = false,
}) => {
  const { colors, radius, iconSizes } = useTheme();
  const { required, checked, setChecked, locked } = useSpecialInstructionsRead(job);
  if (!required) return null;

  const lines = specialInstructionLines(job);

  return (
    <View>
      <View
        style={[
          styles.card,
          compact ? styles.cardCompact : styles.cardFull,
          { backgroundColor: colors.warningSoft, borderColor: colors.warning, borderRadius: radius.lg },
        ]}
        accessibilityRole="summary"
        accessibilityLabel={`Special instructions: ${lines.map((l) => l.text).join('. ')}`}
      >
        <View style={styles.heading}>
          <AlertTriangle size={iconSizes.md} color={colors.warning} strokeWidth={iconSizes.strokeWidth} />
          <AppText variant="overline" tone="warning" style={styles.headingText}>
            Special instructions
          </AppText>
        </View>
        {lines.map((line) => {
          const Icon = ICONS[line.kind];
          return (
            <View key={line.kind} style={styles.row}>
              <Icon size={iconSizes.sm} color={colors.warning} strokeWidth={iconSizes.strokeWidth} />
              <AppText
                variant={compact ? 'small' : 'bodyStrong'}
                tone="heading"
                style={styles.rowText}
              >
                {line.text}
              </AppText>
            </View>
          );
        })}
      </View>
      <Checkbox
        label={SPECIAL_INSTRUCTIONS_CHECK_LABEL}
        checked={checked}
        onToggle={setChecked}
        disabled={locked}
      />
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
  card: {
    borderWidth: 1.5,
    gap: 8,
  },
  cardFull: {
    padding: 14,
  },
  cardCompact: {
    padding: 12,
    marginTop: 12,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headingText: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  rowText: {
    flex: 1,
  },
  hint: {
    textAlign: 'center',
    marginTop: 8,
  },
});
