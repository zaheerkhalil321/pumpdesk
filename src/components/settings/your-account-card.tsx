'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Clock, Loader2, UserRound, UsersRound } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { updateMyName } from '@/features/account/server/actions';
import { updateMyNameSchema, type UpdateMyNameInput } from '@/features/account/schemas';
import type { MyAccount } from '@/features/account/types';
import { reportAction } from '@/lib/action-feedback';

/** Plans Jessie asked to keep in view, not working yet (V2). */
const COMING_SOON = [
  { icon: Clock, label: 'Clock in and out for dispatch' },
  { icon: UsersRound, label: 'More than one admin login' },
] as const;

/** The signed-in person: their name (editable), sign-in email and role (read only). */
export function YourAccountCard({ account }: { account: MyAccount }) {
  const router = useRouter();
  const [isSaving, startSaving] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<UpdateMyNameInput>({
    resolver: zodResolver(updateMyNameSchema),
    defaultValues: { fullName: account.fullName },
  });

  const onSubmit = (values: UpdateMyNameInput) =>
    startSaving(async () => {
      const result = await updateMyName(values);
      if (!reportAction(result, { entity: 'name', refresh: router.refresh })) return;
      reset({ fullName: result.data.fullName });
      toast.success('Name saved');
    });

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <UserRound className="size-4.5" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-foreground sm:text-base">Your account</h3>
          <p className="mt-1 text-xs text-muted-foreground">How your name shows in PumpDesk.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 grid gap-4 sm:grid-cols-2">
        <FormField id="account-name" label="Name" error={errors.fullName?.message}>
          <Input
            id="account-name"
            autoComplete="name"
            placeholder="Your name"
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby="account-name-message"
            {...register('fullName')}
          />
        </FormField>

        <FormField id="account-email" label="Sign-in email" hint="Used to sign in. It can't be changed here.">
          <Input
            id="account-email"
            value={account.email}
            readOnly
            disabled
            aria-describedby="account-email-message"
          />
        </FormField>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          Role
          <Badge variant="secondary">{account.roleLabel}</Badge>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!isDirty || isSaving} className="w-full sm:w-auto">
            {isSaving && <Loader2 className="size-3.5 animate-spin" />}
            Save name
          </Button>
        </div>
      </form>

      <ul className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
        {COMING_SOON.map(({ icon: Icon, label }) => (
          <li key={label} className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <Icon className="size-3.5" />
              {label}
            </span>
            <Badge variant="outline">Coming soon</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
