'use client';

import { createContext, useContext, type ReactNode } from 'react';

import { DEFAULT_TIMEZONE } from '@/lib/us-timezones';

// The default is used only outside the signed-in app, where no company is known yet.
const TimezoneContext = createContext<string>(DEFAULT_TIMEZONE);

/** Shares the company's timezone (set from its main branch) with every screen, so "today" is the shop's today. */
export function TimezoneProvider({ timezone, children }: { timezone: string; children: ReactNode }) {
  return <TimezoneContext.Provider value={timezone}>{children}</TimezoneContext.Provider>;
}

/** The company's IANA timezone, e.g. "America/New_York". */
export function useCompanyTimezone(): string {
  return useContext(TimezoneContext);
}
