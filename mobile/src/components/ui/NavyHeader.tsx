import React from 'react';
import { View, StyleSheet, ViewStyle, Pressable, LayoutChangeEvent } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { fontFamilies } from '@/theme/typography';
import { AppText } from './AppText';
import { BackButton } from './BackButton';

export interface NavyHeaderProps {
  backLabel?: string;
  onBack?: () => void;
  /** Small centred title in the top bar (used by the work ticket). */
  title?: string;
  rightAction?: React.ReactNode;
  /** Large title shown inside the header ("hero" style). */
  heading?: string;
  subheading?: string;
  /** Badge or chip shown under the heading. */
  badge?: React.ReactNode;
  /**
   * How far the page below has scrolled. With it the header sits over the page and folds down to one
   * line as the page scrolls (see useCollapsingHeader).
   */
  scrollY?: SharedValue<number>;
  /** Reports the header's open and folded heights, so the page can start below it. */
  onFullHeight?: (open: number, folded: number) => void;
}

export const NavyHeader: React.FC<NavyHeaderProps> = ({
  backLabel = 'Jobs',
  onBack,
  title,
  rightAction,
  heading,
  subheading,
  badge,
  scrollY,
  onFullHeight,
}) => {
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const collapsing = !!scrollY && !!heading;
  // Natural height of the big heading block; 0 until measured.
  const heroHeight = useSharedValue(0);
  const fallbackScroll = useSharedValue(0);
  const scroll = scrollY ?? fallbackScroll;

  const containerStyle: ViewStyle = {
    backgroundColor: colors.navy,
    // The back button's row is already 48 tall, so it sits right under the status bar without extra space.
    paddingTop: insets.top + (onBack ? 0 : spacing.sm),
    paddingHorizontal: spacing.screenPadding,
    borderBottomLeftRadius: radius.xl + 8,
    borderBottomRightRadius: radius.xl + 8,
    shadowColor: colors.navy,
  };

  // How far the heading has folded away, from 0 (open) to its full height (folded).
  const folded = (y: number, h: number) => {
    'worklet';
    return Math.min(Math.max(y, 0), h);
  };

  const containerAnimated = useAnimatedStyle(() => {
    const h = heroHeight.value;
    if (!collapsing || !h) return { paddingBottom: spacing.lg };
    return {
      paddingBottom: interpolate(folded(scroll.value, h), [0, h], [spacing.lg, spacing.sm]),
    };
  });

  const heroAnimated = useAnimatedStyle(() => {
    const h = heroHeight.value;
    if (!collapsing || !h) return {};
    const d = folded(scroll.value, h);
    return {
      height: h - d,
      opacity: interpolate(d, [0, h * 0.6], [1, 0], Extrapolation.CLAMP),
    };
  });

  const heroInnerAnimated = useAnimatedStyle(() => {
    const h = heroHeight.value;
    if (!collapsing || !h) return {};
    const d = folded(scroll.value, h);
    return {
      transform: [
        { translateY: -d * 0.3 },
        { scale: interpolate(d, [0, h], [1, 0.94], Extrapolation.CLAMP) },
      ],
    };
  });

  // The back label makes way for the job's name as the heading folds.
  const backLabelAnimated = useAnimatedStyle(() => {
    const h = heroHeight.value || 1;
    const d = folded(scroll.value, h);
    return {
      opacity: interpolate(d, [0, h * 0.45], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(d, [0, h * 0.45], [0, -8], Extrapolation.CLAMP) }],
    };
  });

  const compactTitleAnimated = useAnimatedStyle(() => {
    const h = heroHeight.value || 1;
    const d = folded(scroll.value, h);
    return {
      opacity: interpolate(d, [h * 0.55, h], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(d, [h * 0.55, h], [10, 0], Extrapolation.CLAMP) }],
    };
  });

  const onHeroLayout = (e: LayoutChangeEvent) => {
    heroHeight.set(e.nativeEvent.layout.height);
  };

  const onHeaderLayout = (e: LayoutChangeEvent) => {
    if (!onFullHeight) return;
    // Add back what is folded away right now, so the page always gets the open height.
    const h = heroHeight.get();
    const open = e.nativeEvent.layout.height + (h ? folded(scroll.get(), h) : 0);
    onFullHeight(open, open - h - spacing.lg + spacing.sm);
  };

  return (
    <Animated.View
      style={[styles.header, containerStyle, containerAnimated, collapsing && styles.overlay]}
      onLayout={onHeaderLayout}
    >
      <View style={styles.topRow}>
        <View style={[styles.leftSlot, collapsing && styles.leftSlotFill]}>
          {onBack ? (
            <BackButton onPress={onBack} label={collapsing ? undefined : backLabel} tone="navy" />
          ) : null}
          {collapsing && onBack ? (
            <Pressable
              onPress={onBack}
              style={styles.compactSlot}
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              <Animated.View style={backLabelAnimated}>
                <AppText variant="header" tone="navyForeground" numberOfLines={1}>
                  {backLabel}
                </AppText>
              </Animated.View>
              <Animated.View style={[styles.compactTitle, compactTitleAnimated]}>
                <AppText
                  variant="header"
                  tone="navyForeground"
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                  style={styles.compactTitleText}
                >
                  {heading}
                </AppText>
              </Animated.View>
            </Pressable>
          ) : null}
        </View>

        {title ? (
          <View style={styles.titleSlot} pointerEvents="none">
            <AppText variant="header" tone="navyForeground" numberOfLines={2}>
              {title}
            </AppText>
          </View>
        ) : null}

        <View style={styles.rightSlot}>{rightAction || null}</View>
      </View>

      {heading ? (
        <Animated.View style={[styles.heroClip, heroAnimated]}>
          <Animated.View style={[styles.hero, heroInnerAnimated]} onLayout={onHeroLayout}>
            <AppText
              tone="navyForeground"
              style={styles.heading}
              // The biggest text on the screen: grow it only a little so the header leaves room for the job.
              maxFontSizeMultiplier={1.1}
              accessibilityRole="header"
            >
              {heading}
            </AppText>
            {subheading ? (
              <AppText tone="navyForeground" style={styles.subheading} maxFontSizeMultiplier={1.2}>
                {subheading}
              </AppText>
            ) : null}
            {badge ? <View style={styles.badgeRow}>{badge}</View> : null}
          </Animated.View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  header: {
    zIndex: 10,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  topRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  leftSlotFill: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  compactSlot: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
    marginLeft: 8,
  },
  compactTitle: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
  },
  compactTitleText: {
    fontFamily: fontFamilies.bold,
  },
  heroClip: {
    overflow: 'hidden',
  },
  titleSlot: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  rightSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  hero: {
    paddingTop: 12,
  },
  heading: {
    fontFamily: fontFamilies.extrabold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.5,
  },
  subheading: {
    fontFamily: fontFamilies.semibold,
    fontSize: 19,
    lineHeight: 25,
    marginTop: 6,
    opacity: 0.9,
  },
  badgeRow: {
    flexDirection: 'row',
    marginTop: 12,
  },
});
