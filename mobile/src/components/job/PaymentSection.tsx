import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { Banknote, Camera, ImageIcon, RotateCcw, Trash2 } from 'lucide-react-native';

import {
  AppText,
  Button,
  Card,
  NumberField,
  OptionSheet,
  SegmentedControl,
  TextField,
  type OptionSheetOption,
} from '@/components/ui';
import { SectionTitle } from '@/components/ticket/SectionTitle';
import { PhotoViewer } from '@/components/profile/PhotoViewer';
import { TicketPaymentMethod } from '@/api/types';
import { useTheme } from '@/theme';

const METHODS: TicketPaymentMethod[] = ['none', 'cash', 'check'];
const METHOD_LABELS = ['None', 'Cash', 'Check'];

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: false,
  quality: 0.6,
  base64: true,
};

// iOS cannot present a native picker while a modal sheet is still dismissing.
const MODAL_GAP_MS = 350;
const wait = () => new Promise((resolve) => setTimeout(resolve, MODAL_GAP_MS));

type PhotoPickSource = 'camera' | 'library';

export interface PaymentSectionProps {
  method: TicketPaymentMethod;
  amount: string;
  checkNumber: string;
  checkPhotoUri: string | null;
  readOnly?: boolean;
  amountError?: string;
  checkNumberError?: string;
  photoError?: string;
  onChangeMethod: (method: TicketPaymentMethod) => void;
  onChangeAmount: (amount: string) => void;
  onChangeCheckNumber: (checkNumber: string) => void;
  onChangeCheckPhoto: (uri: string | null) => void;
}

export const PaymentSection: React.FC<PaymentSectionProps> = ({
  method,
  amount,
  checkNumber,
  checkPhotoUri,
  readOnly = false,
  amountError,
  checkNumberError,
  photoError,
  onChangeMethod,
  onChangeAmount,
  onChangeCheckNumber,
  onChangeCheckPhoto,
}) => {
  const { colors, radius, iconSizes } = useTheme();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);

  const pickOptions: OptionSheetOption<PhotoPickSource>[] = [
    { value: 'camera', label: 'Take photo', icon: Camera },
    { value: 'library', label: 'Choose from library', icon: ImageIcon },
  ];

  const handlePickSource = async (source: PhotoPickSource) => {
    setSheetOpen(false);
    await wait();

    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Camera access is off',
          'Turn on camera access for PumpDesk in Settings to take a photo of the check.',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
          ],
        );
        return;
      }
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
        : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);

    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    const uri = asset.base64
      ? `data:image/jpeg;base64,${asset.base64}`
      : asset.uri;
    onChangeCheckPhoto(uri);
  };

  return (
    <View>
      <SectionTitle title="Payment collected" icon={Banknote} />
      <Card tone="default" style={styles.card}>
        <View pointerEvents={readOnly ? 'none' : 'auto'} style={readOnly ? styles.readOnlyControl : undefined}>
          <SegmentedControl
            options={METHOD_LABELS}
            selectedIndex={METHODS.indexOf(method)}
            onChange={(i) => {
              if (!readOnly) onChangeMethod(METHODS[i]);
            }}
          />
        </View>

        {method === 'cash' || method === 'check' ? (
          <View style={styles.fields}>
            <NumberField
              label="Amount"
              value={amount}
              onChangeText={onChangeAmount}
              prefix="$"
              placeholder="0.00"
              allowDecimals
              editable={!readOnly}
              error={amountError}
              containerStyle={styles.fieldGap}
            />

            {method === 'check' ? (
              <>
                <TextField
                  label="Check number"
                  value={checkNumber}
                  onChangeText={onChangeCheckNumber}
                  placeholder="e.g. 1042"
                  editable={!readOnly}
                  error={checkNumberError}
                  maxLength={40}
                  containerStyle={styles.fieldGap}
                />

                <View style={styles.photoSection}>
                  <AppText variant="small" tone="default" style={styles.photoLabel}>
                    Check photo
                  </AppText>

                  {checkPhotoUri ? (
                    <View style={styles.photoPreviewWrap}>
                      <Pressable
                        onPress={() => setViewerOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel="View check photo full size"
                        style={[
                          styles.thumbnailFrame,
                          {
                            borderColor: colors.border,
                            backgroundColor: colors.surfaceMuted,
                            borderRadius: radius.md,
                          },
                        ]}
                      >
                        <Image
                          source={{ uri: checkPhotoUri }}
                          style={styles.thumbnail}
                          contentFit="cover"
                        />
                      </Pressable>

                      {!readOnly ? (
                        <View style={styles.photoActions}>
                          {/* Button is always full width, so each sits in its own half of the row. */}
                          <View style={styles.photoActionBtn}>
                            <Button
                              label="Retake"
                              variant="outline"
                              size="sm"
                              leftIcon={<RotateCcw size={iconSizes.sm} color={colors.heading} />}
                              onPress={() => setSheetOpen(true)}
                            />
                          </View>
                          <View style={styles.photoActionBtn}>
                            <Button
                              label="Remove"
                              variant="outline"
                              size="sm"
                              leftIcon={<Trash2 size={iconSizes.sm} color={colors.danger} />}
                              onPress={() => onChangeCheckPhoto(null)}
                            />
                          </View>
                        </View>
                      ) : null}
                    </View>
                  ) : !readOnly ? (
                    <Button
                      label="Take photo of check"
                      variant="outline"
                      outlineTone="link"
                      size="md"
                      leftIcon={<Camera size={iconSizes.sm} color={colors.link} />}
                      onPress={() => setSheetOpen(true)}
                    />
                  ) : (
                    <AppText variant="small" tone="muted">
                      No check photo attached
                    </AppText>
                  )}

                  {photoError ? (
                    <AppText variant="small" tone="danger" style={styles.errorText}>
                      {photoError}
                    </AppText>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
        ) : null}
      </Card>

      <OptionSheet
        visible={sheetOpen}
        title="Check photo"
        options={pickOptions}
        onSelect={handlePickSource}
        onClose={() => setSheetOpen(false)}
      />

      <PhotoViewer
        uri={checkPhotoUri}
        visible={viewerOpen}
        onClose={() => setViewerOpen(false)}
        onChange={
          !readOnly
            ? async () => {
                setViewerOpen(false);
                await wait();
                setSheetOpen(true);
              }
            : undefined
        }
        onRemove={
          !readOnly
            ? () => {
                setViewerOpen(false);
                onChangeCheckPhoto(null);
              }
            : undefined
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 14,
  },
  readOnlyControl: {
    opacity: 0.75,
  },
  fields: {
    marginTop: 16,
  },
  fieldGap: {
    marginBottom: 12,
  },
  photoSection: {
    marginTop: 4,
  },
  photoLabel: {
    marginBottom: 8,
    fontWeight: '600',
  },
  photoPreviewWrap: {
    gap: 10,
  },
  thumbnailFrame: {
    width: '100%',
    height: 160,
    borderWidth: 1,
    overflow: 'hidden',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  photoActions: {
    flexDirection: 'row',
    gap: 10,
  },
  photoActionBtn: {
    flex: 1,
  },
  errorText: {
    marginTop: 6,
  },
});
