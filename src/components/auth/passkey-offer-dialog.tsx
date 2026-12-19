'use client';

import { useState } from 'react';
import { Fingerprint, Loader2, ScanFace } from 'lucide-react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { AuthFormAlert } from '@/components/auth/auth-form-alert';
import { biometricName, registerPasskey, snoozePasskeyOffer } from '@/lib/auth/passkey-service';

interface PasskeyOfferDialogProps {
  open: boolean;
  /** Called once the person turned it on, said "Not now", or closed the dialog. */
  onDone: () => void;
}

/**
 * Shown right after the 6-digit code, the one moment Supabase lets a passkey be added: one tap sets
 * up Face ID / Touch ID so the next sign-in skips the password and the code.
 */
export function PasskeyOfferDialog({ open, onDone }: PasskeyOfferDialogProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = biometricName();
  const Icon = name === 'Face ID' ? ScanFace : Fingerprint;

  const handleTurnOn = async () => {
    setError(null);
    setIsAdding(true);
    const result = await registerPasskey();
    setIsAdding(false);
    if (result.ok) {
      onDone();
      return;
    }
    if (result.cancelled) return;
    setError(result.error);
  };

  const handleNotNow = () => {
    snoozePasskeyOffer();
    onDone();
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !isAdding && handleNotNow()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-brand-light text-brand">
            <Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Sign in faster with {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Next time on this device, just use {name}. No password, no 6-digit code.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AuthFormAlert message={error} />

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isAdding}>Not now</AlertDialogCancel>
          <AlertDialogAction onClick={handleTurnOn} disabled={isAdding}>
            {isAdding ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
            {isAdding ? `Waiting for ${name}...` : `Turn on ${name}`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
