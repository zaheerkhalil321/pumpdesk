'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Fingerprint, Info, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Checkbox } from '@/components/ui/checkbox';
import { FormField } from '@/components/ui/form-field';
import { AuthTicket } from '@/components/auth/auth-ticket';
import { AuthHeader } from '@/components/auth/auth-header';
import { AuthFormAlert } from '@/components/auth/auth-form-alert';
import { AuthSubmitButton } from '@/components/auth/auth-submit-button';
import { AUTH_INPUT_CLASS } from '@/components/auth/auth-styles';
import { MFA_DEFAULT_RETURN, MFA_PATH } from '@/lib/auth/guard';
import { loginSchema, type LoginValues } from '@/lib/auth/schemas';
import { loadWorkspace, signIn } from '@/lib/auth/auth-service';
import {
  biometricName,
  hasPasskeyOnThisDevice,
  isConditionalPasskeySupported,
  signInWithPasskey,
} from '@/lib/auth/passkey-service';

const subscribeNoop = () => () => {};

export function LoginForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [isPasskeyBusy, setIsPasskeyBusy] = useState(false);
  const [showPasskeyHint, setShowPasskeyHint] = useState(false);
  // The Face ID / Touch ID button shows only where a passkey was added or used before. Elsewhere a
  // passkey (say one synced through iCloud) still appears as a suggestion in the email box.
  const hasDevicePasskey = useSyncExternalStore(subscribeNoop, hasPasskeyOnThisDevice, () => false);
  const autofillAbort = useRef<AbortController | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  });

  const onSubmit = async (values: LoginValues) => {
    setFormError(null);
    const result = await signIn(values);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setIsRedirecting(true);
    const workspace = await loadWorkspace();
    if (!workspace.ok) {
      setIsRedirecting(false);
      setFormError(workspace.error);
      return;
    }
    // Every user has a second step (set up an app, or enter its code) before the board.
    // A full page load, so pages cached for a previous user are never shown to this one.
    window.location.assign(MFA_PATH);
  };

  const openBoardAfterPasskey = async () => {
    setIsPasskeyBusy(true);
    setIsRedirecting(true);
    const workspace = await loadWorkspace();
    if (!workspace.ok) {
      setIsPasskeyBusy(false);
      setIsRedirecting(false);
      setFormError(workspace.error);
      return;
    }
    // Passkey sign-in proves both device possession and Face ID / Touch ID; go straight to the board.
    window.location.assign(MFA_DEFAULT_RETURN);
  };

  // Passkey suggestions in the email box (Conditional UI). The browser shows one only when this
  // device holds a passkey for the site, so people without one never see a prompt.
  useEffect(() => {
    let stopped = false;
    const listen = async () => {
      if (!(await isConditionalPasskeySupported())) return;
      while (!stopped) {
        const controller = new AbortController();
        autofillAbort.current = controller;
        const result = await signInWithPasskey({ conditional: true, signal: controller.signal });
        if (stopped || controller.signal.aborted) return;
        if (result.ok) {
          await openBoardAfterPasskey();
          return;
        }
        // Passkeys are turned off on the server: the password form is all there is, so say nothing.
        if (!result.cancelled && result.disabled) return;
        // The server's challenge lasts 5 minutes; fetch a fresh one and keep listening.
        if (!result.cancelled && !result.expired) {
          setFormError(result.error);
          return;
        }
        if (result.cancelled) return;
      }
    };
    void listen();
    return () => {
      stopped = true;
      autofillAbort.current?.abort();
    };
  }, []);

  const handlePasskeySignIn = async () => {
    setFormError(null);
    setShowPasskeyHint(false);
    // Only one passkey prompt may be open: stop the email box suggestion first.
    autofillAbort.current?.abort();
    setIsPasskeyBusy(true);
    const result = await signInWithPasskey();
    if (!result.ok) {
      setIsPasskeyBusy(false);
      // The browser never says whether this site has a passkey on the device (a privacy rule), so a
      // closed prompt most often means none was set up yet: say how, without calling it an error.
      if (result.cancelled) setShowPasskeyHint(true);
      else setFormError(result.error);
      return;
    }
    await openBoardAfterPasskey();
  };

  const isBusy = isSubmitting || isRedirecting || isPasskeyBusy;

  return (
    <AuthTicket>
      <div className="flex flex-col gap-7">
        <AuthHeader title="Sign in" />

        <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
          <AuthFormAlert message={formError} />

          <FormField id="email" label="Email" error={errors.email?.message}>
            <Input
              id="email"
              type="email"
              autoComplete="username webauthn"
              placeholder="you@company.com"
              autoFocus
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-message' : undefined}
              className={AUTH_INPUT_CLASS}
              {...register('email')}
            />
          </FormField>

          <FormField
            id="password"
            label="Password"
            error={errors.password?.message}
            labelAction={
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground"
              >
                Forgot password?
              </Link>
            }
          >
            <PasswordInput
              id="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-message' : undefined}
              className={AUTH_INPUT_CLASS}
              {...register('password')}
            />
          </FormField>

          <Controller
            control={control}
            name="rememberMe"
            render={({ field }) => (
              <div className="flex items-center gap-2.5">
                <Checkbox
                  id="rememberMe"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  className="focus-visible:ring-0 aria-[checked=true]:border-foreground aria-[checked=true]:bg-foreground"
                />
                <label
                  htmlFor="rememberMe"
                  className="cursor-pointer select-none text-sm text-muted-foreground"
                >
                  Keep me signed in
                </label>
              </div>
            )}
          />

          <AuthSubmitButton
            isLoading={isSubmitting || (isRedirecting && !isPasskeyBusy)}
            disabled={isBusy}
            label="Sign in"
            loadingLabel="Signing in..."
          />

          {hasDevicePasskey && (
            <>
              <div className="relative flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                <span>or</span>
                <span className="h-px flex-1 bg-border" />
              </div>

              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={handlePasskeySignIn}
                className="h-11 w-full rounded-lg text-sm font-semibold"
              >
                {isPasskeyBusy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Fingerprint className="size-4" />
                )}
                {isPasskeyBusy ? `Waiting for ${biometricName()}...` : `Sign in with ${biometricName()}`}
              </Button>

              {showPasskeyHint && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-lg border border-brand-border bg-brand-light px-3.5 py-3 text-sm text-brand-text animate-in fade-in slide-in-from-top-1 duration-200"
                >
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <span>
                    <span className="font-semibold">Not set up on this device yet?</span> Sign in with your password
                    and code once. We&apos;ll offer to turn it on.
                  </span>
                </div>
              )}
            </>
          )}
        </form>
      </div>
    </AuthTicket>
  );
}
