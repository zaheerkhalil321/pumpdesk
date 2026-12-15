import React, { useEffect } from 'react';
import { View, StyleSheet, LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { ChevronDown } from 'lucide-react-native';
import { useTheme } from '@/theme';

const DURATION = 260;
const EASING = Easing.out(Easing.cubic);

export interface CollapsibleProps {
  open: boolean;
  children: React.ReactNode;
}

/** Content that slides open and closed. Its height is measured, so it fits whatever is inside. */
export const Collapsible: React.FC<CollapsibleProps> = ({ open, children }) => {
  const contentHeight = useSharedValue(0);
  const progress = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, { duration: DURATION, easing: EASING });
  }, [open, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    height: contentHeight.value * progress.value,
    opacity: progress.value,
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    contentHeight.value = e.nativeEvent.layout.height;
  };

  return (
    <Animated.View
      style={[styles.clip, animatedStyle]}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
    >
      <View style={styles.measure} onLayout={onLayout}>
        {children}
      </View>
    </Animated.View>
  );
};

export interface AccordionChevronProps {
  open: boolean;
  /** 'soft' sits on a card, 'plain' next to a heading. */
  tone?: 'soft' | 'plain';
}

/** The round arrow that turns over as its section opens and closes. */
export const AccordionChevron: React.FC<AccordionChevronProps> = ({ open, tone = 'soft' }) => {
  const { colors, iconSizes, radius } = useTheme();
  const turn = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    turn.value = withTiming(open ? 1 : 0, { duration: DURATION, easing: EASING });
  }, [open, turn]);

  const turnStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 180}deg` }],
  }));

  return (
    <View
      style={[
        styles.chevronCircle,
        {
          borderRadius: radius.full,
          backgroundColor: tone === 'soft' ? colors.surface : colors.surfaceMuted,
          borderColor: colors.border,
        },
      ]}
    >
      <Animated.View style={turnStyle}>
        <ChevronDown size={iconSizes.md} color={colors.heading} strokeWidth={iconSizes.strokeWidth} />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
  measure: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
  chevronCircle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
