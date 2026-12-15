import React from 'react';
import { View, StyleSheet, Pressable, ViewStyle } from 'react-native';
import { MessageSquare, Phone } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';
import { fontFamilies } from '@/theme/typography';
import { openTextDispatch, openCallDispatch } from '@/features/contact-dispatch';
import { AppText } from './AppText';
import { useDispatchPhone } from '@/hooks/useDispatchPhone';
import { useLargeText } from '@/hooks/useLargeText';

export interface ContactDispatchButtonsProps {
  /** Leave out to use the company's dispatch number (see useDispatchPhone). */
  dispatchPhone?: string;
  style?: ViewStyle;
}

export const ContactDispatchButtons: React.FC<ContactDispatchButtonsProps> = ({
  dispatchPhone: given,
  style,
}) => {
  const { colors, radius, iconSizes } = useTheme();
  const companyPhone = useDispatchPhone();
  const largeText = useLargeText();
  const dispatchPhone = given || companyPhone;

  if (!dispatchPhone) {
    return (
      <AppText variant="small" tone="muted" style={[styles.missing, style]}>
        Dispatch&apos;s number isn&apos;t set up yet. Ask your company to add it.
      </AppText>
    );
  }

  const handleText = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    openTextDispatch(dispatchPhone);
  };

  const handleCall = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    openCallDispatch(dispatchPhone);
  };

  return (
    <View
      style={[styles.container, largeText ? styles.containerStacked : null, style]}
      testID="contact-dispatch-buttons"
    >
      <Pressable
        onPress={handleText}
        style={({ pressed }) => [
          styles.button,
          largeText ? styles.buttonStacked : null,
          {
            borderRadius: radius.md,
            borderColor: colors.primarySoftBorder,
            backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Text Dispatch"
      >
        <MessageSquare
          size={18}
          color={colors.primary}
          strokeWidth={iconSizes.strokeWidth}
          style={styles.icon}
        />
        <AppText
          style={[styles.label, { color: colors.heading }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          Text Dispatch
        </AppText>
      </Pressable>

      <Pressable
        onPress={handleCall}
        style={({ pressed }) => [
          styles.button,
          largeText ? styles.buttonStacked : null,
          {
            borderRadius: radius.md,
            borderColor: colors.primarySoftBorder,
            backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Call Dispatch"
      >
        <Phone
          size={18}
          color={colors.primary}
          strokeWidth={iconSizes.strokeWidth}
          style={styles.icon}
        />
        <AppText
          style={[styles.label, { color: colors.heading }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          Call Dispatch
        </AppText>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
  },
  containerStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  button: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  buttonStacked: {
    flex: 0,
    width: '100%',
  },
  icon: {
    marginRight: 8,
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: fontFamilies.semibold,
    fontSize: 17,
  },
  missing: {
    textAlign: 'center',
  },
});
