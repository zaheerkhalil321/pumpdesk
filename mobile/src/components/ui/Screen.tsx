import { useTheme } from '@/theme';
import { useFocusEffect, useNavigation } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  RefreshControlProps,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedScrollHandler,
} from 'react-native-reanimated';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** The part of a navigator used here: it can be told the status bar colour, and knows the one around it. */
interface StatusBarNavigator {
  setOptions: (options: { statusBarStyle: 'light' | 'dark' }) => void;
  getParent: () => StatusBarNavigator | undefined;
}

/** Room kept between the bottom of the field being typed in and the top of the keyboard. */
const KEYBOARD_GAP = 24;

export interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  style?: ViewStyle;
  contentContainerStyle?: ViewStyle;
  headerBackground?: 'default' | 'navy';
  keyboardAvoiding?: boolean;
  /** Set false on screens inside the tab bar, which already handles the bottom safe area. */
  bottomInset?: boolean;
  /** Pull-to-refresh, for scrolling screens. */
  refreshControl?: React.ReactElement<RefreshControlProps>;
  /** Turn scrolling off for a moment, e.g. while a finger is drawing a signature. */
  scrollEnabled?: boolean;
  /** Lets the screen scroll itself, e.g. to the first field with an error. */
  scrollRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
  /** Kept up to date on the UI thread with how far the page has scrolled (for a header that folds, see useCollapsingHeader). */
  scrollY?: SharedValue<number>;
  /** Extra room at the top of the page, for a header that sits over it. */
  contentInsetTop?: number;
}

export const Screen: React.FC<ScreenProps> = ({
  children,
  scroll = false,
  padded = true,
  style,
  contentContainerStyle,
  headerBackground = 'default',
  keyboardAvoiding = true,
  bottomInset = true,
  refreshControl,
  scrollEnabled = true,
  scrollRef: outerScrollRef,
  scrollY: sharedScrollY,
  contentInsetTop = 0,
}) => {
  const { colors, spacing, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const ownScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollRef = outerScrollRef ?? ownScrollRef;
  const scrollY = useRef(0);

  // Native UI-thread scroll handler so collapsing headers run at 120fps with zero JS-bridge lag.
  const animatedScrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      if (sharedScrollY) {
        sharedScrollY.set(event.contentOffset.y);
      }
    },
  });

  // When the keyboard opens, scroll so the whole field being typed in (not just its first line)
  // sits above the keyboard with a little room under it.
  useEffect(() => {
    if (!scroll) return;
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      const input = TextInput.State.currentlyFocusedInput();
      if (!input) return;
      input.measureInWindow((_x, y, _w, height) => {
        const overlap = y + height + KEYBOARD_GAP - e.endCoordinates.screenY;
        const currentY = sharedScrollY ? sharedScrollY.get() : scrollY.current;
        if (overlap > 0) scrollRef.current?.scrollTo({ y: currentY + overlap, animated: true });
      });
    });
    return () => sub.remove();
  }, [scroll, scrollRef, sharedScrollY]);

  const statusBarStyle =
    headerBackground === 'navy' || isDark ? 'light' : 'dark';

  // Tabs keep other screens mounted, so only the focused screen sets the status bar colour.
  // On iPhone the navigator around a screen decides the colour, so every one of them is told.
  const navigation = useNavigation<StatusBarNavigator>();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(statusBarStyle);
      if (Platform.OS !== 'ios') return;
      for (let nav: StatusBarNavigator | undefined = navigation; nav; nav = nav.getParent()) {
        nav.setOptions({ statusBarStyle });
      }
    }, [navigation, statusBarStyle]),
  );

  const containerStyle: ViewStyle = {
    flex: 1,
    backgroundColor: colors.background,
  };

  const topPadding = headerBackground === 'navy' ? 0 : insets.top;

  const innerStyle: ViewStyle = {
    paddingHorizontal: padded ? spacing.screenPadding : 0,
    paddingTop: topPadding,
    paddingBottom: (bottomInset ? insets.bottom : 0) + spacing.md,
  };

  // The page's own top padding, kept under a header that sits over it.
  const contentTopPadding =
    (StyleSheet.flatten(contentContainerStyle)?.paddingTop as number | undefined) ?? topPadding;

  const mergedContentStyle = [
    innerStyle,
    contentContainerStyle,
    contentInsetTop ? { paddingTop: contentTopPadding + contentInsetTop } : null,
  ];

  const content = scroll ? (
    sharedScrollY ? (
      <Animated.ScrollView
        ref={scrollRef as React.RefObject<Animated.ScrollView | null>}
        onScroll={animatedScrollHandler}
        scrollEventThrottle={16}
        style={style}
        contentContainerStyle={mergedContentStyle}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        scrollEnabled={scrollEnabled}
      >
        {children}
      </Animated.ScrollView>
    ) : (
      <ScrollView
        ref={scrollRef}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={32}
        style={style}
        contentContainerStyle={mergedContentStyle}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        scrollEnabled={scrollEnabled}
      >
        {children}
      </ScrollView>
    )
  ) : (
    // Above the tab bar the screen's own list scrolls right up to the bar, with no strip of page colour between.
    <View style={[{ flex: 1 }, innerStyle, !bottomInset && { paddingBottom: 0 }, style]}>{children}</View>
  );

  return (
    <View style={containerStyle}>
      {/* A scrolling screen handles the keyboard itself (above), so only fixed screens need this. */}
      {keyboardAvoiding && !scroll && Platform.OS === 'ios' ? (
        <KeyboardAvoidingView style={styles.keyboardAvoid} behavior="padding">
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  keyboardAvoid: {
    flex: 1,
  },
});
