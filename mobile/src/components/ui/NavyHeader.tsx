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
  /** Compact status pill shown on the right of the top bar once the hero folds away. */
  compactRight?: React.ReactNode;
  /** Large title shown inside the header ("hero" style). */
  heading?: string;
  subheading?: string;
  /** Badge or chip shown under the heading. */
  badge?: React.ReactNode;
  /**
   * How far the page below has scrolled. With it the header sits over the page and folds down to a
   * compact bar (title + 1-line address + status badge) as the page scrolls.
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
  compactRight,
  heading,
  subheading,
  badge,
  scrollY,
  onFullHeight,
}) => {
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const collapsing = !!scrollY && !!heading;
  // Natural height of the big heading block; measured once (never animated via layout).
  const heroHeight = useSharedValue(0);
  const fallbackScroll = useSharedValue(0);
  const scroll = scrollY ?? fallbackScroll;

  const topPad = insets.top + (onBack ? 0 : spacing.sm);
  const cornerRadius = radius.xl + 8;
  // Total vertical travel when folding: the hero block + difference in bottom padding.
  const padDelta = spacing.lg - spacing.sm;

  const folded = (y: number, h: number) => {
    'worklet';
    const maxTravel = h + padDelta;
    if (maxTravel <= 0) return 0;
    return Math.min(Math.max(y, 0), maxTravel);
  };

  // Pure GPU transform for the rounded navy backdrop — zero Yoga layout recalculation on scroll.
  const backdropAnimated = useAnimatedStyle(() => {
    const h = heroHeight.value;
    if (!collapsing || !h) return { transform: [{ translateY: 0 }] };
    const d = folded(scroll.value, h);
    return {
      transform: [{ translateY: -d }],
    };
  });

  // Hero glides up in lockstep with the backdrop and fades late so there is never a blank navy gap.
  const heroAnimated = useAnimatedStyle(() => {
    const h = heroHeight.value;
    if (!collapsing || !h) return { opacity: 1, transform: [{ translateY: 0 }] };
    const maxTravel = h + padDelta;
    const d = folded(scroll.value, h);
    return {
      opacity: interpolate(d, [maxTravel * 0.25, maxTravel * 0.9], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: -d * 0.9 }],
    };
  });

  // The back label makes way for the compact title + address as the heading folds.
  const backLabelAnimated = useAnimatedStyle(() => {
    const h = heroHeight.value;
    if (!collapsing || !h) return { opacity: 1, transform: [{ translateY: 0 }] };
    const maxTravel = h + padDelta;
    const d = folded(scroll.value, h);
    return {
      opacity: interpolate(d, [maxTravel * 0.15, maxTravel * 0.55], [1, 0], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(d, [maxTravel * 0.15, maxTravel * 0.55], [0, -6], Extrapolation.CLAMP) },
      ],
    };
  });

  const compactTitleAnimated = useAnimatedStyle(() => {
    const h = heroHeight.value;
    if (!collapsing || !h) return { opacity: 0, transform: [{ translateY: 6 }] };
    const maxTravel = h + padDelta;
    const d = folded(scroll.value, h);
    return {
      opacity: interpolate(d, [maxTravel * 0.45, maxTravel * 0.85], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(d, [maxTravel * 0.45, maxTravel * 0.85], [6, 0], Extrapolation.CLAMP) },
      ],
    };
  });

  const onHeroLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0 && heroHeight.get() !== h) {
      heroHeight.set(h);
    }
  };

  const onHeaderLayout = (e: LayoutChangeEvent) => {
    if (!onFullHeight) return;
    const open = e.nativeEvent.layout.height;
    const h = heroHeight.get();
    onFullHeight(open, Math.max(0, open - h - padDelta));
  };

  const staticContainerStyle: ViewStyle = {
    paddingTop: topPad,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.screenPadding,
  };

  const nonCollapsingBgStyle: ViewStyle = {
    backgroundColor: colors.navy,
    borderBottomLeftRadius: cornerRadius,
    borderBottomRightRadius: cornerRadius,
    shadowColor: colors.navy,
  };

  return (
    <View
      pointerEvents={collapsing ? 'box-none' : 'auto'}
      style={[
        styles.header,
        staticContainerStyle,
        collapsing ? styles.overlay : nonCollapsingBgStyle,
      ]}
      onLayout={onHeaderLayout}
    >
      {/* GPU-animated rounded navy backdrop (only in collapsing mode) */}
      {collapsing ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.backdrop,
              {
                backgroundColor: colors.navy,
                borderBottomLeftRadius: cornerRadius,
                borderBottomRightRadius: cornerRadius,
                shadowColor: colors.navy,
              },
              backdropAnimated,
            ]}
          />
          {/* Solid navy cover behind the pinned top bar so scrolled hero clips cleanly behind it */}
          <View
            pointerEvents="none"
            style={[
              styles.topCover,
              {
                backgroundColor: colors.navy,
                height: topPad + 52,
              },
            ]}
          />
        </>
      ) : null}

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
                  tone="navyForeground"
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                  style={styles.compactTitleText}
                >
                  {heading}
                </AppText>
                {subheading ? (
                  <AppText
                    tone="navyForeground"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.1}
                    style={styles.compactSubText}
                  >
                    {subheading}
                  </AppText>
                ) : null}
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

        <View style={styles.rightSlot}>
          {collapsing && compactRight ? (
            <Animated.View style={compactTitleAnimated}>{compactRight}</Animated.View>
          ) : null}
          {rightAction || null}
        </View>
      </View>

      {heading ? (
        <View
          style={styles.heroClip}
          pointerEvents={collapsing ? 'none' : 'auto'}
        >
          <Animated.View style={[styles.hero, heroAnimated]} onLayout={onHeroLayout}>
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
        </View>
      ) : null}
    </View>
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
  backdrop: {
    ...StyleSheet.absoluteFill,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  topCover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
  },
  topRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 2,
  },
  leftSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  leftSlotFill: {
    flex: 1,
    minWidth: 0,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    shadowOpacity: 0,
    elevation: 0,
  },
  compactSlot: {
    flex: 1,
    minWidth: 0,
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
    fontSize: 16.5,
    lineHeight: 20,
  },
  compactSubText: {
    fontFamily: fontFamilies.medium,
    fontSize: 12.5,
    lineHeight: 16,
    opacity: 0.78,
    marginTop: 1,
  },
  heroClip: {
    overflow: 'hidden',
    zIndex: 1,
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
    gap: 8,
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
