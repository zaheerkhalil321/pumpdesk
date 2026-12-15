import React from 'react';
import { View, StyleSheet } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { AppText } from '@/components/ui';
import { useLargeText } from '@/hooks/useLargeText';
import { useTheme } from '@/theme';
import { fontFamilies } from '@/theme/typography';

export interface SectionTitleProps {
  title: string;
  icon: LucideIcon;
  /** Small muted text on the right, e.g. "Only visible to dispatch". */
  hint?: string;
}

export const SectionTitle: React.FC<SectionTitleProps> = ({ title, icon: Icon, hint }) => {
  const { colors, radius } = useTheme();
  const largeText = useLargeText();
  const hintText = hint ? (
    <AppText style={[styles.hint, { color: colors.mutedForeground }]}>{hint}</AppText>
  ) : null;

  return (
    <View style={styles.row}>
      <View style={[styles.tile, { backgroundColor: colors.primarySoft, borderRadius: radius.sm }]}>
        <Icon size={16} color={colors.primary} strokeWidth={2.2} />
      </View>
      <View style={styles.titleBox}>
        <AppText style={[styles.title, { color: colors.heading }]} accessibilityRole="header">
          {title}
        </AppText>
        {/* With large text the hint goes under the title, so the title is not broken mid-word. */}
        {largeText ? hintText : null}
      </View>
      {largeText ? null : hintText}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  tile: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBox: {
    flex: 1,
  },
  title: {
    fontFamily: fontFamilies.bold,
    fontSize: 18,
  },
  hint: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
  },
});
