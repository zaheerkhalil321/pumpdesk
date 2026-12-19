'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { cn } from '@/lib/utils';
import { reportAction } from '@/lib/action-feedback';
import { ComingSoonBadge } from '@/components/settings/coming-soon-badge';
import { Switch } from '@/components/ui/switch';
import { setContactNotificationPref } from '@/features/notifications/server/actions';
import type { ContactNotificationRow, NotificationEvent } from '@/features/notifications/events';

interface ContactNotificationPreferencesProps {
  contactId: string;
  /** The contact's first name, for the help text. */
  firstName: string;
  rows: ContactNotificationRow[];
  canEdit: boolean;
}

/** On / off switches for the customer texts this contact receives, saved per contact. */
export function ContactNotificationPreferences({ contactId, firstName, rows, canEdit }: ContactNotificationPreferencesProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [choices, setChoices] = useState<Partial<Record<NotificationEvent, boolean>>>({});

  const choiceOf = (row: ContactNotificationRow) => choices[row.code] ?? row.contactChoice;

  const toggle = (row: ContactNotificationRow, enabled: boolean) => {
    setChoices((current) => ({ ...current, [row.code]: enabled }));
    startTransition(async () => {
      const result = await setContactNotificationPref({ contactId, event: row.code, enabled });
      const ok = reportAction(result, { entity: 'preference', refresh: () => router.refresh() });
      if (!ok) setChoices((current) => ({ ...current, [row.code]: row.contactChoice ?? undefined }));
    });
  };

  return (
    <div className="bg-card rounded-2xl border border-border p-5 shadow-2xs space-y-3 text-xs">
      <div>
        <h3 className="text-sm font-bold text-foreground">Text alerts</h3>
        <p className="text-muted-foreground mt-0.5">
          Texts {firstName} gets on orders where they are the job contact. The same texts as in Settings &gt;
          Notifications.
        </p>
      </div>

      <ul className="divide-y divide-border">
        {rows.map((row) => {
          const choice = choiceOf(row);
          const on = row.companyEnabled && choice !== false;
          const source = !row.companyEnabled
            ? 'Off for the company'
            : choice === null
              ? 'Company default'
              : 'Set for this contact';
          return (
            <li key={row.code} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-foreground text-xs">{row.label}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {row.when}
                  {row.automatic && ` · ${source}`}
                </p>
              </div>
              {row.automatic ? (
                <div className="inline-flex items-center gap-2 shrink-0">
                  <Switch
                    checked={on}
                    disabled={!canEdit || !row.companyEnabled || isPending}
                    onCheckedChange={(checked) => toggle(row, checked)}
                    aria-label={row.label}
                  />
                  <span className={cn('text-xs font-semibold w-7 text-left', on ? 'text-brand' : 'text-muted-foreground')}>
                    {on ? 'On' : 'Off'}
                  </span>
                </div>
              ) : (
                <ComingSoonBadge />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
