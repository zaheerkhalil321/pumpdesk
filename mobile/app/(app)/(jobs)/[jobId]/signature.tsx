import React, { useState, useRef } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import SignatureScreen, {
  SignatureViewRef,
} from 'react-native-signature-canvas';
import { Edit2 } from 'lucide-react-native';
import {
  Screen,
  NavyHeader,
  AppText,
  TextField,
  Button,
} from '@/components/ui';
import { useJob } from '@/hooks/useJobs';
import { useTicket, useSaveTicket } from '@/hooks/useTicket';
import { MAX_SIGNER_NAME } from '@/features/ticket-schema';
import { useTheme } from '@/theme';
import { lightColors } from '@/theme/colors';

export default function SignatureCaptureScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const router = useRouter();
  const { colors, iconSizes, radius } = useTheme();

  const { data: job } = useJob(jobId);
  const { data: ticket } = useTicket(jobId);
  const saveTicketMutation = useSaveTicket();

  const signatureRef = useRef<SignatureViewRef>(null);

  const defaultCustomer = job?.customerName || '';
  // Blank on purpose: the operator types the name of the person who actually signs.
  const [signerName, setSignerName] = useState(ticket?.signerName || '');
  const [signatureData, setSignatureData] = useState<string | null>(
    ticket?.signaturePng || null,
  );
  // Loaded into the pad once. Feeding every new stroke back in made the pad redraw itself mid-signature,
  // which dropped strokes.
  const [savedSignature] = useState<string | undefined>(
    ticket?.signaturePng || undefined,
  );
  // The page stays still while a finger is on the pad, so the signature doesn't jump.
  const [isSigning, setIsSigning] = useState(false);
  const [triedSave, setTriedSave] = useState(false);

  const jobSubtitle = `${job?.jobName || defaultCustomer} · ${job?.site.street || job?.site.label || ''}`;

  const handleOK = (signature: string) => {
    setSignatureData(signature);
  };

  const handleClear = () => {
    signatureRef.current?.clearSignature();
    setSignatureData(null);
  };

  const handleSave = async () => {
    setTriedSave(true);
    if (!signerName.trim() || !signatureData || !jobId) return;

    if (ticket) {
      await saveTicketMutation.mutateAsync({
        ...ticket,
        signerName: signerName.trim(),
        signaturePng: signatureData,
        signedAt: new Date().toISOString(),
      });
    } else {
      await saveTicketMutation.mutateAsync({
        jobId,
        arrivedOnSiteAt: job?.steps.arrived_site || null,
        startedPourAt: job?.steps.started_pumping || null,
        finishedPourAt: job?.steps.finished_pumping || null,
        departedSiteAt: job?.steps.departed_site || null,
        yardsPumped: null,
        hose3inFt: null,
        hose4inFt: null,
        extras: [],
        comments: '',
        paymentMethod: 'none',
        paymentAmount: null,
        checkNumber: null,
        checkPhotoUri: null,
        checkPhotoPath: null,
        signaturePath: null,
        signerName: signerName.trim(),
        signaturePng: signatureData,
        signedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    router.back();
  };

  // A signature is optional, but once someone signs, their name is required.
  const isSaveDisabled = !signatureData;
  const nameError =
    triedSave && signatureData && !signerName.trim()
      ? 'Type the name of the person signing'
      : undefined;

  return (
    <View style={styles.root}>
      <NavyHeader
        backLabel="Job"
        onBack={() => router.back()}
        heading="Customer signature"
        subheading={jobSubtitle}
      />

      <Screen
        scroll
        scrollEnabled={!isSigning}
        padded
        headerBackground="navy"
        keyboardAvoiding
        contentContainerStyle={styles.content}
      >
        {/* Customer Name Field */}
        <TextField
          label="Name of person signing"
          value={signerName}
          onChangeText={setSignerName}
          maxLength={MAX_SIGNER_NAME}
          placeholder="Type their name"
          helperText="Required when someone signs"
          error={nameError}
          autoCapitalize="words"
          rightIcon={
            <Edit2 size={iconSizes.sm} color={colors.mutedForeground} />
          }
        />

        {/* Signature Pad */}
        <View style={styles.padSection}>
          <View
            onTouchStart={() => setIsSigning(true)}
            onTouchEnd={() => setIsSigning(false)}
            onTouchCancel={() => setIsSigning(false)}
            style={[
              styles.padContainer,
              {
                backgroundColor: lightColors.surface,
                borderColor: colors.border,
                borderRadius: radius.md,
              },
            ]}
          >
            <SignatureScreen
              ref={signatureRef}
              onOK={handleOK}
              onBegin={() => setIsSigning(true)}
              onEnd={() => {
                setIsSigning(false);
                signatureRef.current?.readSignature();
              }}
              scrollable={false}
              webStyle={PAD_STYLE}
              dataURL={savedSignature}
              // The pad is a web page: without this, a long press opens the iOS text menu ("AutoFill").
              webviewProps={{ textInteractionEnabled: false }}
            />

            {!signatureData ? (
              <View style={styles.signHereOverlay} pointerEvents="none">
                <AppText
                  variant="body"
                  style={[
                    styles.signHereText,
                    { color: lightColors.mutedForeground },
                  ]}
                >
                  Sign here
                </AppText>
              </View>
            ) : null}

            <TouchableOpacity
              onPress={handleClear}
              style={styles.clearButton}
              accessibilityRole="button"
              accessibilityLabel="Clear signature"
            >
              <AppText variant="small" style={{ color: lightColors.link }}>
                Clear
              </AppText>
            </TouchableOpacity>
          </View>
        </View>

        {/* Save Button */}
        <View style={styles.bottomSection}>
          <Button
            label="Save signature"
            variant="primary"
            size="lg"
            disabled={isSaveDisabled}
            onPress={handleSave}
          />
        </View>
      </Screen>
    </View>
  );
}

// CSS inside the pad's web page. No text selection or long-press menu, and touches only draw.
const PAD_STYLE = `
  * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  canvas { touch-action: none; }
  .m-signature-pad { box-shadow: none; border: none; background-color: #FFFFFF; }
  .m-signature-pad--body { border: none; background-color: #FFFFFF; }
  .m-signature-pad--footer { display: none; }
  body, html { width: 100%; height: 100%; background-color: #FFFFFF; }
`;

const styles = StyleSheet.create({
  content: {
    paddingTop: 20,
  },
  root: {
    flex: 1,
  },
  headerInfo: {
    marginTop: 16,
    marginBottom: 20,
  },
  title: {
    marginBottom: 4,
  },
  subtitle: {
    lineHeight: 20,
  },
  padSection: {
    marginTop: 8,
    marginBottom: 16,
  },
  padContainer: {
    height: 240,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  signHereOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signHereText: {
    opacity: 0.6,
  },
  clearButton: {
    position: 'absolute',
    bottom: 12,
    right: 14,
    padding: 6,
  },
  bottomSection: {
    marginTop: 16,
    marginBottom: 40,
  },
});
