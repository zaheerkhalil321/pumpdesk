'use client';

import { useEffect, useState, useSyncExternalStore, useTransition } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { Fingerprint, KeyRound, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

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
import { Button } from '@/components/ui/button';
import { useCompanyTimezone } from '@/components/providers/timezone-provider';
import {
  deletePasskey,
  isPasskeySupported,
  listPasskeys,
  registerPasskey,
  type PasskeyItem,
} from '@/lib/auth/passkey-service';

const subscribeNoop = () => () => {};

/**
 * Lets the signed-in user register and remove Face ID / Touch ID passkeys for 1-tap web sign-in.
 */
export function PasskeyCard() {
  const timeZone = useCompanyTimezone();
  const supported = useSyncExternalStore(subscribeNoop, isPasskeySupported, () => true);
  const [disabledByServer, setDisabledByServer] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PasskeyItem | null>(null);
  const [isAdding, startAdding] = useTransition();
  const [isDeleting, startDeleting] = useTransition();

  useEffect(() => {
    if (!supported) return;
    let active = true;
    listPasskeys().then((result) => {
      if (!active) return;
      if (result.ok) {
        setPasskeys(result.data);
      } else if (result.disabled) {
        setDisabledByServer(true);
      }
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [supported]);

  const handleAdd = () => {
    startAdding(async () => {
      const result = await registerPasskey();
      if (!result.ok) {
        if (result.disabled) setDisabledByServer(true);
        if (!result.cancelled) {
          toast.error('Could not add Face ID / Touch ID', { description: result.error });
        }
        return;
      }
      setPasskeys((prev) => [result.data, ...prev]);
      toast.success('Face ID / Touch ID added', {
        description: 'You can now sign in on this device with one tap.',
      });
    });
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    startDeleting(async () => {
      const result = await deletePasskey(target.id);
      if (!result.ok) {
        toast.error('Could not remove passkey', { description: result.error });
        return;
      }
      setPasskeys((prev) => prev.filter((item) => item.id !== target.id));
      setPendingDelete(null);
      toast.success('Passkey removed');
    });
  };

  const canAdd = supported && !disabledByServer && !isAdding;

  // Passkeys are not turned on for this server: nothing to set up, so the card stays out of the way.
  if (disabledByServer) return null;

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
            <Fingerprint className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-foreground sm:text-base">Face ID &amp; Touch ID</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Sign in with one tap using this device&apos;s Face ID, Touch ID, or Windows Hello instead of typing your
              password and 6-digit code.
            </p>
          </div>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={handleAdd} disabled={!canAdd} className="shrink-0">
          {isAdding ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
          {isAdding ? 'Waiting for device...' : 'Add this device'}
        </Button>
      </div>

      {!supported && (
        <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
          This browser does not support Face ID or Touch ID passkeys. Try Safari, Chrome, or Edge on a supported device.
        </p>
      )}

      {supported && loaded && passkeys.length > 0 && (
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {passkeys.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-3 first:pt-3 last:pb-0">
              <div className="flex min-w-0 items-center gap-2.5">
                <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{item.friendlyName}</p>
                  <p className="text-xs text-muted-foreground">
                    Added {formatInTimeZone(item.createdAt, timeZone, 'MMM d, yyyy')}
                    {item.lastUsedAt && ` · Last used ${formatInTimeZone(item.lastUsedAt, timeZone, 'MMM d, yyyy')}`}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPendingDelete(item)}
                className="shrink-0 text-muted-foreground hover:text-destructive"
                aria-label={`Remove ${item.friendlyName}`}
              >
                <Trash2 className="size-3.5" />
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={Boolean(pendingDelete)} onOpenChange={(next) => !isDeleting && !next && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-orange-50 text-orange-600">
              <Trash2 />
            </AlertDialogMedia>
            <AlertDialogTitle>Remove this passkey?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.friendlyName} will no longer be able to sign in with Face ID or Touch ID. You can still
              sign in with your password and authenticator app.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={isDeleting}>
              {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Remove passkey
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
