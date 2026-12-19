'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, Info, MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AlertSoundCard } from '@/components/settings/alert-sound-card';
import { CustomerNotificationsCard } from '@/components/settings/customer-notifications-card';
import type { NotificationRuleRow } from '@/features/notifications/events';

/** What an operator is texted. The order-changed and daily schedule texts come later. */
const OPERATOR_TEXTS = [
  {
    id: 'dispatch',
    title: 'Job dispatched',
    when: 'Sent when dispatch sends a job. It asks them to open the app and acknowledge it.',
    live: true,
  },
  {
    id: 'changed',
    title: 'Order changed',
    when: 'Sent when a job they already have changes (time, place, pump, yards, notes), is cancelled or goes to another operator, asking them to check the app.',
    live: true,
  },
  {
    id: 'daily',
    title: 'Daily schedule',
    when: "The next day's jobs, the evening before.",
    live: false,
  },
] as const;

interface NotificationsSettingsTabProps {
  notificationRules: NotificationRuleRow[];
  canEditNotifications: boolean;
}

export function NotificationsSettingsTab({ notificationRules, canEditNotifications }: NotificationsSettingsTabProps) {
  const [activeSubTab, setActiveSubTab] = useState<'customers' | 'operators' | 'office'>('customers');

  const navRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const nav = navRef.current;
    const button = tabRefs.current[activeSubTab];
    if (nav && button) {
      const buttonRect = button.getBoundingClientRect();
      const navRect = nav.getBoundingClientRect();
      const buttonCenter = buttonRect.left + buttonRect.width / 2;
      const navCenter = navRect.left + navRect.width / 2;
      nav.scrollBy({
        left: buttonCenter - navCenter,
        behavior: 'smooth',
      });
    }
  }, [activeSubTab]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* ── Sub-tabs Header (Customers, Operators, Office alerts) ── */}
      <div className="border-b border-slate-200/90 pb-0">
        <nav
          ref={navRef}
          className="flex space-x-6 sm:space-x-8 overflow-x-auto scrollbar-none scroll-smooth -mb-px py-1"
        >
          {[
            { id: 'customers' as const, label: 'Customers' },
            { id: 'operators' as const, label: 'Operators' },
            { id: 'office' as const, label: 'Office alerts' },
          ].map((tab) => {
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={cn(
                  'pb-3 pt-1 text-xs sm:text-sm font-semibold transition-colors relative cursor-pointer shrink-0 whitespace-nowrap',
                  isActive
                    ? 'text-brand'
                    : 'text-slate-500 hover:text-slate-900'
                )}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand rounded-full transition-all" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ────────────────────────────────────────────────────────── */}
      {/* SUBTAB 1: CUSTOMERS (matches settings-notifications 1.png) */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeSubTab === 'customers' && (
        <div className="space-y-5">
          <p className="text-xs sm:text-sm text-slate-500">
            Default messages for assigned job contacts.
          </p>

          <CustomerNotificationsCard rules={notificationRules} canEdit={canEditNotifications} />

          {/* Bottom Banner */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <Info className="h-4 w-4 text-slate-400 shrink-0" />
              <span>Each contact can have these texts turned off on their own page. That choice comes first.</span>
            </div>
            <Link
              href="/contacts"
              className="text-brand font-semibold hover:underline inline-flex items-center gap-1"
            >
              <span>Go to contacts</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* ── Operators: the two texts an operator gets ── */}
      {activeSubTab === 'operators' && (
        <div className="space-y-5">
          <p className="text-xs sm:text-sm text-slate-500">
            Texts sent to pump operators. Everything else they see in the PumpDesk app.
          </p>

          <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs divide-y divide-slate-100">
            {OPERATOR_TEXTS.map((text) => (
              <div key={text.id} className="flex flex-col gap-1.5 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:px-6">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-900">{text.title}</p>
                  <p className="text-xs text-slate-500">{text.when}</p>
                </div>
                <span
                  className={cn(
                    'inline-flex w-fit shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                    text.live ? 'bg-brand text-white shadow-2xs' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  {text.live ? 'On' : 'Coming soon'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Office alerts: the bell on this device. Texts to the office come later. ── */}
      {activeSubTab === 'office' && (
        <div className="space-y-5">
          <AlertSoundCard />
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-2xs">
            <MessageSquare className="mx-auto h-6 w-6 text-slate-400" />
            <p className="mt-3 text-sm font-bold text-slate-900">Coming soon</p>
            <p className="mt-1 text-xs text-slate-500">Texts to your office about jobs will be set up here.</p>
          </div>
        </div>
      )}
    </div>
  );
}
