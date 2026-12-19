import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '@/api/types';
import { AppText, Button } from '@/components/ui';

interface JobLoadFailedProps {
  error: unknown;
  onRetry: () => void;
}

/** A job that could not be opened, and nothing saved on the phone to show instead. */
export const JobLoadFailed: React.FC<JobLoadFailedProps> = ({ error, onRetry }) => {
  const code = error instanceof ApiError ? error.code : 'unknown';
  const isGone = code === 'forbidden' || code === 'not_found';
  return (
    <View style={styles.wrapper}>
      <AppText variant="headline" tone="heading" style={styles.text}>
        {isGone ? 'This job is not on your list' : 'This job did not load'}
      </AppText>
      <AppText variant="body" tone="muted" style={styles.text}>
        {isGone
          ? 'Dispatch may have given it to someone else. Call dispatch if you think it is yours.'
          : code === 'offline'
            ? 'No connection. Check your signal and try again.'
            : 'Something went wrong. Try again.'}
      </AppText>
      {isGone ? null : <Button label="Try again" variant="outline" size="md" onPress={onRetry} />}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginTop: 32, gap: 12 },
  text: { textAlign: 'center' },
});
