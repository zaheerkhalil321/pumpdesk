import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { CheckCircle2, MapPin, Navigation } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

import { AppText, Button } from '@/components/ui';
import { useTheme } from '@/theme';
import { fontFamilies } from '@/theme/typography';

export interface ActiveStepCardProps {
  /** Bold step heading (e.g. "Arrive at shop"). */
  title: string;
  /** Primary destination name or hint (e.g. "Midcoast Concrete Pumping"). */
  locationTitle: string;
  /** Optional street/town subline. */
  locationSubtitle?: string | null;
  /** Primary CTA label (e.g. "Arrived at shop"). */
  actionLabel: string;
  actionLoading?: boolean;
  onAction: () => void;
  /** Compact Navigate pill button on the top right of the card. */
  navigateLabel?: string;
  onNavigate?: () => void;
}

const LiveDot: React.FC = () => {
  const { colors, radius } = useTheme();
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 1500, easing: Easing.out(Easing.ease) }), -1);
  }, [pulse]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.45 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 1.1 }],
  }));

  return (
    <View style={styles.liveDotWrap}>
      <Animated.View
        style={[
          styles.liveDotRing,
          { backgroundColor: colors.primary, borderRadius: radius.full },
          ringStyle,
        ]}
      />
      <View
        style={[
          styles.liveDotCore,
          { backgroundColor: colors.primary, borderRadius: radius.full },
        ]}
      />
    </View>
  );
};

/**
 * Elevated hero card for the operator's active step: destination, compact one-tap Navigate pill,
 * and primary CTA grouped in one clean surface without duplicating the address.
 */
export const ActiveStepCard: React.FC<ActiveStepCardProps> = ({
  title,
  locationTitle,
  locationSubtitle,
  actionLabel,
  actionLoading = false,
  onAction,
  navigateLabel = 'Navigate',
  onNavigate,
}) => {
  const { colors, radius, iconSizes } = useTheme();

  const handleNavigate = () => {
    if (!onNavigate) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onNavigate();
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.xl,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.statusRow}>
          <LiveDot />
          <AppText variant="overline" tone="primary">
            Next action
          </AppText>
        </View>

        {onNavigate ? (
          <Pressable
            onPress={handleNavigate}
            style={({ pressed }) => [
              styles.navPill,
              {
                backgroundColor: pressed ? colors.primarySoftBorder : colors.primarySoft,
                borderColor: colors.primarySoftBorder,
                borderRadius: radius.full,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`${navigateLabel}, ${locationTitle}`}
          >
            <Navigation size={15} color={colors.link} strokeWidth={2.2} />
            <AppText variant="small" tone="link" style={styles.pillText}>
              {navigateLabel}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <AppText style={[styles.title, { color: colors.heading }]}>{title}</AppText>

      <View style={styles.locationRow}>
        <MapPin size={18} color={colors.mutedForeground} strokeWidth={2} style={styles.pinIcon} />
        <View style={styles.locationTextWrap}>
          <AppText variant="bodyStrong" tone="heading">
            {locationTitle}
          </AppText>
          {locationSubtitle ? (
            <AppText variant="small" tone="muted" style={styles.locationSub}>
              {locationSubtitle}
            </AppText>
          ) : null}
        </View>
      </View>

      <Button
        label={actionLabel}
        variant="primary"
        size="lg"
        leftIcon={<CheckCircle2 size={iconSizes.sm} color={colors.primaryForeground} strokeWidth={2.2} />}
        loading={actionLoading}
        onPress={onAction}
        style={styles.cta}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    padding: 14,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveDotWrap: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDotRing: {
    position: 'absolute',
    width: 12,
    height: 12,
  },
  liveDotCore: {
    width: 8,
    height: 8,
  },
  navPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  pillText: {
    fontFamily: fontFamilies.semibold,
  },
  title: {
    fontFamily: fontFamilies.bold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  pinIcon: {
    marginTop: 2,
  },
  locationTextWrap: {
    flex: 1,
  },
  locationSub: {
    marginTop: 2,
  },
  cta: {
    marginTop: 4,
  },
});
