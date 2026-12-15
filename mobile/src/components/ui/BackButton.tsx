import React from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from './AppText';

export interface BackButtonProps {
  onPress: () => void;
  /** Text next to the arrow, e.g. "Jobs". Without it only the round arrow shows. */
  label?: string;
  /** 'navy' on the navy header, 'light' on a plain screen. */
  tone?: 'navy' | 'light';
}

const BACK_SIZE = 40;

/** The round back arrow used on every screen, so all back buttons look the same. */
export const BackButton: React.FC<BackButtonProps> = ({ onPress, label, tone = 'light' }) => {
  const { colors, iconSizes, radius } = useTheme();
  const color = tone === 'navy' ? colors.navyForeground : colors.heading;

  return (
    <Pressable
      onPress={onPress}
      style={styles.button}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={label ? `Back to ${label}` : 'Back'}
    >
      <View style={styles.circle}>
        <View style={[styles.fill, { backgroundColor: color, borderRadius: radius.full, opacity: tone === 'navy' ? 0.14 : 0.08 }]} />
        <ChevronLeft size={iconSizes.md} color={color} strokeWidth={iconSizes.strokeWidth} />
      </View>
      {label ? (
        <AppText variant="header" tone={tone === 'navy' ? 'navyForeground' : 'heading'} style={styles.label}>
          {label}
        </AppText>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: 48,
  },
  circle: {
    width: BACK_SIZE,
    height: BACK_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: {
    ...StyleSheet.absoluteFill,
  },
  label: {
    marginLeft: 8,
  },
});
