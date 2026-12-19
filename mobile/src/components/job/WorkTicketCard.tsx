import React from 'react';
import { View, StyleSheet } from 'react-native';
import { FileText } from 'lucide-react-native';
import { AppText, Badge, Button, Card } from '@/components/ui';
import type { BadgeTone } from '@/components/ui/Badge';
import { useTheme } from '@/theme';
import { fontFamilies } from '@/theme/typography';

export interface WorkTicketCardProps {
  statusLabel: string;
  statusTone: BadgeTone;
  buttonLabel: string;
  submitted: boolean;
  /** Another step is the main action on screen (Start or Finish pumping): the ticket button steps back to an outline. */
  secondary?: boolean;
  onPress: () => void;
}

export const WorkTicketCard: React.FC<WorkTicketCardProps> = ({
  statusLabel,
  statusTone,
  buttonLabel,
  submitted,
  secondary = false,
  onPress,
}) => {
  const { colors, radius } = useTheme();

  return (
    <Card tone="soft" style={{ ...styles.card, borderRadius: radius.xl }}>
      <View style={styles.head}>
        <View style={[styles.iconTile, { backgroundColor: colors.primary, borderRadius: radius.md }]}>
          <FileText size={20} color={colors.primaryForeground} strokeWidth={2.2} />
        </View>
        <View style={styles.headText}>
          <AppText style={[styles.title, { color: colors.heading }]}>Work ticket</AppText>
          <Badge label={statusLabel} tone={statusTone} dot={statusTone === 'warning'} />
        </View>
      </View>

      <Button
        label={buttonLabel}
        variant={submitted || secondary ? 'outline' : 'primary'}
        size="md"
        caption={!submitted ? 'You can do this later' : undefined}
        onPress={onPress}
      />
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 14,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  iconTile: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 4,
  },
  title: {
    fontFamily: fontFamilies.bold,
    fontSize: 18,
  },
});
