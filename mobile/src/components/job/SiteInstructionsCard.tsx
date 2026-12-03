import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ClipboardList } from 'lucide-react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme';

/**
 * Dispatch's "Jobsite instructions" for the operator (gate code, where to set up, ...), shown on the
 * job screen so it can't be missed. Renders nothing when there are none.
 */
export const SiteInstructionsCard: React.FC<{ text: string | null }> = ({ text }) => {
  const { colors, radius, iconSizes } = useTheme();
  if (!text) return null;

  return (
    <View
      style={[styles.card, { backgroundColor: colors.warningSoft, borderColor: colors.warning, borderRadius: radius.lg }]}
      accessibilityRole="summary"
      accessibilityLabel={`Jobsite instructions: ${text}`}
    >
      <View style={styles.heading}>
        <ClipboardList size={iconSizes.md} color={colors.warning} strokeWidth={iconSizes.strokeWidth} />
        <AppText variant="overline" tone="warning">
          Jobsite instructions
        </AppText>
      </View>
      <AppText variant="bodyStrong" tone="heading">
        {text}
      </AppText>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1.5,
    padding: 14,
    gap: 6,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
