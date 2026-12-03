import React from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { ChevronRight, Navigation } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import { AppText } from './AppText';

export interface NavigateButtonProps {
  label: string; // e.g. "Navigate to shop" or "Navigate to job site"
  subLabel?: string; // e.g. "Midcoast Concrete Pumping · Warren, ME"
  onPress: () => void;
  style?: ViewStyle;
}

export const NavigateButton: React.FC<NavigateButtonProps> = ({
  label,
  subLabel,
  onPress,
  style,
}) => {
  const { colors, radius, spacing, heights, iconSizes } = useTheme();

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.button,
        {
          borderRadius: radius.md,
          borderColor: colors.link,
          backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          minHeight: heights.secondaryButton,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.md,
        },
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${label}${subLabel ? `, ${subLabel}` : ''}`}
    >
      {/* Icon in a soft square, then the words left-aligned so a long address reads in full. */}
      <View style={[styles.iconBox, { backgroundColor: colors.primarySoft, borderRadius: radius.sm }]}>
        <Navigation size={iconSizes.md} color={colors.link} strokeWidth={iconSizes.strokeWidth} />
      </View>
      <View style={styles.textContainer}>
        <AppText variant="button" tone="link">
          {label}
        </AppText>
        {subLabel ? (
          <AppText variant="small" tone="muted" style={styles.subLabelText} numberOfLines={2}>
            {subLabel}
          </AppText>
        ) : null}
      </View>
      <ChevronRight size={iconSizes.md} color={colors.link} strokeWidth={iconSizes.strokeWidth} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    flex: 1,
    minWidth: 0,
  },
  subLabelText: {
    marginTop: 2,
  },
});
