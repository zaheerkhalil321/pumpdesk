import { AppearanceRow } from '@/components/profile/AppearanceRow';
import { PhotoViewer } from '@/components/profile/PhotoViewer';
import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { ProfileStats } from '@/components/profile/ProfileStats';
import { SettingsRow } from '@/components/profile/SettingsRow';
import { SettingsSection } from '@/components/profile/SettingsSection';
import { AppText, OptionSheet, Screen } from '@/components/ui';
import { outbox } from '@/api';
import { useAuth } from '@/hooks/useAuth';
import { useNavigationApp } from '@/hooks/useNavigationApp';
import { usePhotoEditor } from '@/hooks/usePhotoEditor';
import { useProfileStats } from '@/hooks/useProfileStats';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { useQueryClient } from '@tanstack/react-query';
import { availableNavigationApps } from '@/features/navigation-urls';
import { formatPhoneForDisplay } from '@/lib/phone';
import { useTheme } from '@/theme';
import { useTabBarSpace } from '@/components/ui/TabBar';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { LogOut, Navigation } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';

// Read from app.json ("version"), so it never goes out of date.
const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

const NAV_APPS = availableNavigationApps(Platform.OS === 'ios' ? 'ios' : 'android');

export default function ProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { spacing } = useTheme();
  const tabBarSpace = useTabBarSpace();
  const { operator, signOut } = useAuth();
  const photo = usePhotoEditor();
  const stats = useProfileStats();

  useRefetchOnFocus(() => {
    void queryClient.refetchQueries({ queryKey: ['jobs', 'today'], type: 'active' });
    void queryClient.refetchQueries({ queryKey: ['time-entries'], type: 'active' });
  });

  const { app: navApp, setApp: setNavApp } = useNavigationApp();
  const [navSheetOpen, setNavSheetOpen] = useState(false);

  const fullName = operator ? `${operator.firstName} ${operator.lastName}`.trim() : '';
  const initials = operator
    ? `${operator.firstName.charAt(0)}${operator.lastName.charAt(0)}`
    : '';
  const companyName = operator?.company?.name ?? '';

  const handleSignOut = () => {
    const unsent = outbox.getQueue().length;
    Alert.alert(
      'Sign out of PumpDesk?',
      unsent > 0
        ? `${unsent === 1 ? '1 change has' : `${unsent} changes have`} not reached dispatch yet. They will only be sent after you sign in again on this phone.`
        : 'You will need your phone number to sign back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: async () => {
            await signOut();
            router.replace('/(auth)/sign-in');
          },
        },
      ],
    );
  };

  return (
    <Screen scroll padded={false} headerBackground="navy" bottomInset={false}>
      <ProfileHeader
        fullName={fullName}
        initials={initials}
        companyName={companyName}
        phone={operator?.phone ? formatPhoneForDisplay(operator.phone) : undefined}
        photoUri={photo.photoUri}
        onPressPhoto={photo.pressPhoto}
        onEditPhoto={photo.editPhoto}
      />

      <View style={[styles.body, { paddingHorizontal: spacing.screenPadding, paddingBottom: tabBarSpace }]}>
        <ProfileStats stats={stats} />

        <SettingsSection title="Preferences">
          <SettingsRow
            icon={Navigation}
            tint="blue"
            label="Navigation app"
            value={NAV_APPS.find((a) => a.value === navApp)?.label}
            onPress={() => setNavSheetOpen(true)}
          />
          <AppearanceRow showDivider={false} />
        </SettingsSection>

        <SettingsSection>
          <SettingsRow
            icon={LogOut}
            tint="red"
            label="Sign out"
            destructive
            showDivider={false}
            onPress={handleSignOut}
          />
        </SettingsSection>

        <View style={styles.footer}>
          <AppText variant="caption" tone="muted">
            Version {APP_VERSION}
          </AppText>
        </View>
      </View>

      <OptionSheet title="Profile photo" {...photo.sheet} />
      <PhotoViewer {...photo.viewer} />
      <OptionSheet
        visible={navSheetOpen}
        title="Navigation app"
        options={NAV_APPS}
        selected={navApp}
        onSelect={(value) => {
          setNavApp(value);
          setNavSheetOpen(false);
        }}
        onClose={() => setNavSheetOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    paddingTop: 20,
    paddingBottom: 40,
  },
  footer: {
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
});
