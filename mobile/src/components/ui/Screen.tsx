import { useTheme } from '@/theme';
import { useFocusEffect } from 'expo-router';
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

import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
}) => {
  const { colors, spacing, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollY = useRef(0);

  // When the keyboard opens, scroll so the whole field being typed in (not just its first line)
  // sits above the keyboard with a little room under it.
  useEffect(() => {
    if (!scroll) return;
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      const input = TextInput.State.currentlyFocusedInput();
      if (!input) return;
      input.measureInWindow((_x, y, _w, height) => {
        const overlap = y + height + KEYBOARD_GAP - e.endCoordinates.screenY;
        if (overlap > 0) scrollRef.current?.scrollTo({ y: scrollY.current + overlap, animated: true });
      });
    });
    return () => sub.remove();
  }, [scroll]);

  const statusBarStyle =
    headerBackground === 'navy' || isDark ? 'light' : 'dark';

  // Tabs keep other screens mounted, so only the focused screen sets the status bar colour.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(statusBarStyle);
    }, [statusBarStyle]),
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

  const content = scroll ? (
    <ScrollView
      ref={scrollRef}
      onScroll={(e) => {
        scrollY.current = e.nativeEvent.contentOffset.y;
      }}
      scrollEventThrottle={32}
      style={style}
      contentContainerStyle={[innerStyle, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      // iOS scrolls the field being typed in above the keyboard; a swipe down puts the keyboard away.
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}
      scrollEnabled={scrollEnabled}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, innerStyle, style]}>{children}</View>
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
