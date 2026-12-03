import React from 'react';
import { View, StyleSheet, Modal, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, type LucideIcon } from 'lucide-react-native';
import { AppText } from './AppText';
import { Button } from './Button';
import { useTheme } from '@/theme';
import { fontFamilies } from '@/theme/typography';

export interface OptionSheetOption<T extends string> {
  value: T;
  label: string;
  /** Red, for an action that removes something. */
  destructive?: boolean;
  /** Shown in a soft square before the label, e.g. a camera for "Take photo". */
  icon?: LucideIcon;
}

export interface OptionSheetProps<T extends string> {
  visible: boolean;
  title: string;
  options: OptionSheetOption<T>[];
  /** Leave out for an action list (no check mark). */
  selected?: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}

/** Bottom sheet with a single-choice list. */
export function OptionSheet<T extends string>({
  visible,
  title,
  options,
  selected,
  onSelect,
  onClose,
}: OptionSheetProps<T>) {
  const { colors, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              paddingHorizontal: spacing.screenPadding,
              paddingBottom: insets.bottom + spacing.base,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <AppText variant="headline" tone="heading" style={styles.title}>
            {title}
          </AppText>
          {/* The choices sit together in one card, split by thin lines. */}
          <View
            style={[
              styles.card,
              { borderRadius: radius.lg, borderColor: colors.border, backgroundColor: colors.surface },
            ]}
          >
            {options.map((option, index) => {
              const isSelected = option.value === selected;
              const Icon = option.icon;
              const tint = option.destructive ? colors.danger : isSelected ? colors.primary : colors.heading;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => onSelect(option.value)}
                  accessibilityRole={selected === undefined ? 'button' : 'radio'}
                  accessibilityState={selected === undefined ? undefined : { selected: isSelected }}
                  style={({ pressed }) => [
                    styles.option,
                    {
                      backgroundColor: pressed ? colors.surfaceMuted : isSelected ? colors.primarySoft : 'transparent',
                      borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                      borderTopColor: colors.border,
                    },
                  ]}
                >
                  {Icon ? (
                    <View
                      style={[
                        styles.iconBox,
                        {
                          borderRadius: radius.md,
                          backgroundColor: option.destructive ? colors.dangerSoft : colors.primarySoft,
                        },
                      ]}
                    >
                      <Icon size={20} color={option.destructive ? colors.danger : colors.primary} strokeWidth={2.2} />
                    </View>
                  ) : null}
                  <AppText style={[styles.optionText, { color: tint }]}>{option.label}</AppText>
                  {isSelected ? <Check size={20} color={colors.primary} strokeWidth={2.6} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Button label="Cancel" variant="outline" onPress={onClose} style={styles.cancel} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    marginBottom: 14,
  },
  title: {
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  option: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  iconBox: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    flex: 1,
    fontFamily: fontFamilies.semibold,
    fontSize: 17,
  },
  cancel: {
    marginTop: 12,
  },
});
