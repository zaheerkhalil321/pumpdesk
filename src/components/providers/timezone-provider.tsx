'use client';

import { createContext, useContext, type ReactNode } from 'react';

/** Used only outside the signed-in app, where no company is known yet. */
const FALLBACK_TIMEZONE = 'America/Chicago';

const TimezoneContext = createContext<string>(FALLBACK_TIMEZONE);

/** Shares the company's timezone (set from its main branch) with every screen, so "today" is the shop's today. */
export function TimezoneProvider({ timezone, children }: { timezone: string; children: ReactNode }) {
  return <TimezoneContext.Provider value={timezone}>{children}</TimezoneContext.Provider>;
}

/** The company's IANA timezone, e.g. "America/New_York". */
export function useCompanyTimezone(): string {
  return useContext(TimezoneContext);
}
