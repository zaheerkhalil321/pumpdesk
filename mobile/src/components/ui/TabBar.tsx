import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useTheme } from '@/theme';
import { fontFamilies } from '@/theme/typography';
import { MAX_FONT_SCALE } from './AppText';

/** Height of the floating bar itself. */
export const TAB_BAR_HEIGHT = 66;
/** Space between the bar and the bottom of the screen when the phone has no home indicator. */
const MIN_BOTTOM_GAP = 12;
/** Inset of the selected-tab bubble inside the bar. */
const BUBBLE_INSET = 6;
/** A quick spring with a touch of overshoot, like the system tab bar. */
const BUBBLE_SPRING = { damping: 18, stiffness: 180, mass: 0.7 };

/** Liquid Glass needs iOS 26; some iOS 26 betas lack the API, so both checks are needed. */
const GLASS_SUPPORTED = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

/** "#2DD4BF" at `alpha` opacity, for tints that let the glass show through. */
function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const n = parseInt(full.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** True while the operator has asked the phone to reduce transparency. */
function useReduceTransparency(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((on) => {
        if (active) setReduce(on);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * How much room a tab screen leaves at the bottom of its content, so the last rows can scroll out
 * from under the floating tab bar.
 */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return TAB_BAR_HEIGHT + Math.max(insets.bottom, MIN_BOTTOM_GAP) + 24;
}

/**
 * A floating capsule over the bottom of the screen. On iOS 26 it is Liquid Glass, so the screen shows
 * through it as it scrolls; elsewhere (and with Reduce Transparency) it is a solid capsule. The selected
 * tab sits in a tinted bubble that springs across when the tab changes.
 */
export const TabBar: React.FC<BottomTabBarProps> = ({ state, descriptors, emitter, navigateToTab, insets }) => {
  const { colors, iconSizes, isDark } = useTheme();
  const reduceTransparency = useReduceTransparency();
  const glass = GLASS_SUPPORTED && !reduceTransparency;
  const [barWidth, setBarWidth] = useState(0);

  const count = state.routes.length;
  const slotWidth = barWidth > 0 ? (barWidth - BUBBLE_INSET * 2) / count : 0;
  const index = state.index;

  // Where the bubble sits. It springs to a new tab, but jumps straight there on the first layout.
  const bubbleX = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (slotWidth <= 0) return;
    const target = index * slotWidth;
    bubbleX.value = placed.current ? withSpring(target, BUBBLE_SPRING) : target;
    placed.current = true;
  }, [index, slotWidth, bubbleX]);
  const bubbleStyle = useAnimatedStyle(() => ({ transform: [{ translateX: bubbleX.value }] }));

  const onLayout = (event: LayoutChangeEvent) => setBarWidth(event.nativeEvent.layout.width);

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, MIN_BOTTOM_GAP) }]}>
      <View
        onLayout={onLayout}
        role="tablist"
        style={[
          styles.bar,
          { shadowColor: colors.navy },
          !glass && {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: StyleSheet.hairlineWidth,
          },
        ]}
      >
        {glass ? (
          <GlassView
            glassEffectStyle="regular"
            colorScheme={isDark ? 'dark' : 'light'}
            style={[StyleSheet.absoluteFill, styles.capsule]}
          />
        ) : null}

        {slotWidth > 0 ? (
          <Animated.View
            style={[
              styles.bubble,
              {
                width: slotWidth,
                backgroundColor: glass ? withAlpha(colors.primary, isDark ? 0.2 : 0.16) : colors.primarySoft,
                borderColor: withAlpha(colors.primary, isDark ? 0.35 : 0.25),
              },
              bubbleStyle,
            ]}
          />
        ) : null}

        {state.routes.map((route, routeIndex) => {
          const focused = routeIndex === index;
          const { options } = descriptors[route.key];
          const label = options.title ?? route.name;
          const color = focused ? colors.primary : glass ? colors.foreground : colors.mutedForeground;

          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              Haptics.selectionAsync().catch(() => {});
              navigateToTab(route.key);
            }
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              style={({ pressed }) => [styles.item, pressed && !focused && styles.pressed]}
              role="tab"
              aria-selected={focused}
              accessibilityLabel={label}
            >
              {options.tabBarIcon?.({ focused, color, size: iconSizes.md })}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.label, { color, fontFamily: focused ? fontFamilies.semibold : fontFamilies.medium }]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const RADIUS = TAB_BAR_HEIGHT / 2;

const styles = StyleSheet.create({
  wrap: {
    // Taps outside the capsule reach the screen behind it.
    pointerEvents: 'box-none',
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
  },
  bar: {
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: BUBBLE_INSET,
    borderRadius: RADIUS,
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  capsule: {
    borderRadius: RADIUS,
    overflow: 'hidden',
  },
  bubble: {
    pointerEvents: 'none',
    position: 'absolute',
    left: BUBBLE_INSET,
    top: BUBBLE_INSET,
    bottom: BUBBLE_INSET,
    borderRadius: RADIUS - BUBBLE_INSET,
    borderWidth: StyleSheet.hairlineWidth,
  },
  item: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 4,
  },
  pressed: {
    transform: [{ scale: 0.94 }],
  },
  label: {
    fontSize: 12,
  },
});
