'use client';

import React from 'react';
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNavbar } from "@/components/layout/mobile-navbar";
import { SettingsProvider, useSettings } from "@/components/providers/settings-provider";
import { MotionProvider } from "@/components/providers/motion-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { SettingsOverlay } from "@/components/settings/settings-overlay";
import { cn } from "@/lib/utils";
import type { NavCounts } from "@/features/orders/types";
import type { Workspace } from "@/features/branches/types";
import type { VolumeUnit } from "@/features/company/volume";
import { TimezoneProvider } from "@/components/providers/timezone-provider";
import { VolumeUnitProvider } from "@/components/providers/volume-unit-provider";
import { CompanyBrandThemeSync } from "@/components/providers/brand-theme-provider";
import type { BrandTheme } from "@/features/company/brand-theme";

import { usePathname } from "next/navigation";

function AppShellInner({
  children,
  navCounts,
  logoUrl,
  workspace,
}: {
  children: React.ReactNode;
  navCounts: NavCounts;
  logoUrl: string | null;
  workspace: Workspace;
}) {
  const { isOpen } = useSettings();
  const pathname = usePathname();
  const isSettingsRoute = pathname?.startsWith('/settings');

  return (
    <div className="flex flex-col md:flex-row h-screen w-screen overflow-hidden bg-background">
      {/* Mobile top navigation & drawer (visible on mobile < md) */}
      <MobileNavbar navCounts={navCounts} workspace={workspace} />

      {/* Desktop sidebar (visible on desktop md+) */}
      <AppSidebar navCounts={navCounts} logoUrl={logoUrl} workspace={workspace} />

      {/* Main workspace container */}
      <div className="flex flex-1 flex-col overflow-hidden min-w-0 relative">

        {/* Workspace content */}
        <main
          className={cn(
            'flex-1 overflow-auto bg-muted/30 transition-[opacity,filter] duration-300 ease-out',
            isOpen && !isSettingsRoute && 'opacity-40 blur-[2px] pointer-events-none'
          )}
        >
          {children}
        </main>

        {/* Quick theme settings overlay — only shown on other pages */}
        {!isSettingsRoute && <SettingsOverlay />}
      </div>
    </div>
  );
}

export function AppShell({
  children,
  navCounts,
  logoUrl,
  workspace,
  volumeUnit,
  brandTheme,
  timezone,
}: {
  children: React.ReactNode;
  navCounts: NavCounts;
  logoUrl: string | null;
  workspace: Workspace;
  volumeUnit: VolumeUnit;
  brandTheme: BrandTheme;
  /** The company's timezone, from its main branch. */
  timezone: string;
}) {
  return (
    <QueryProvider>
      <MotionProvider>
        <SettingsProvider>
          <CompanyBrandThemeSync theme={brandTheme} />
          <TimezoneProvider timezone={timezone}>
            <VolumeUnitProvider unit={volumeUnit}>
              <AppShellInner navCounts={navCounts} logoUrl={logoUrl} workspace={workspace}>{children}</AppShellInner>
            </VolumeUnitProvider>
          </TimezoneProvider>
        </SettingsProvider>
      </MotionProvider>
    </QueryProvider>
  );
}