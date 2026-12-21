'use client';

import React, { useState } from 'react';
import { LiveTime } from '@/components/layout/branch-clock';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  Calendar,
  FileText,
  Users,
  Contact,
  Truck,
  UserCheck,
  Settings,
  ChevronDown,
  MapPin,
  Receipt,
} from 'lucide-react';
import { navPrefetch } from '@/components/layout/nav-prefetch';
import { cn } from '@/lib/utils';

import {
  Sheet,
  SheetContent,
} from '@/components/ui/sheet';
import { ModalCloseButton } from '@/components/ui/modal-close-button';
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { PumpDeskLogo } from '@/components/ui/pumpdesk-logo';
import type { NavCounts } from '@/features/orders/types';
import type { Workspace } from '@/features/branches/types';
import { ActiveBranchLine, WorkspaceMenuContent } from '@/components/layout/workspace-menu';

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeType?: 'schedule' | 'count';
  matchPrefix?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    title: 'Schedule',
    href: '/schedule',
    icon: Calendar,
    badgeType: 'schedule',
    matchPrefix: true,
  },
  {
    title: 'Orders',
    href: '/orders',
    icon: FileText,
    badgeType: 'count',
    matchPrefix: true,
  },
  {
    title: 'Tickets',
    href: '/tickets',
    icon: Receipt,
    badgeType: 'count',
    matchPrefix: true,
  },
  {
    title: 'Customers',
    href: '/customers',
    icon: Users,
    matchPrefix: true,
  },
  {
    title: 'Contacts',
    href: '/contacts',
    icon: Contact,
    matchPrefix: true,
  },
  {
    title: 'Pumps',
    href: '/pumps',
    icon: Truck,
    matchPrefix: true,
  },
  {
    title: 'Operators',
    href: '/operators',
    icon: UserCheck,
    matchPrefix: true,
  },
  {
    title: 'Map',
    href: '/map',
    icon: MapPin,
    matchPrefix: true,
  },
];

/** Adds the live count to the Schedule, Orders, and Tickets links. */
function withBadge(item: NavItem, counts: NavCounts): NavItem {
  if (item.href === '/schedule') return { ...item, badge: counts.today > 0 ? `${counts.today} today` : undefined };
  if (item.href === '/orders') return { ...item, badge: counts.orders > 0 ? String(counts.orders) : undefined };
  if (item.href === '/tickets') return { ...item, badge: counts.tickets && counts.tickets > 0 ? String(counts.tickets) : undefined };
  return item;
}

export function MobileNavbar({ navCounts, workspace }: { navCounts: NavCounts; workspace: Workspace }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isYardMenuOpen, setIsYardMenuOpen] = useState(false);


  const handleOpenSettings = () => {
    setIsOpen(false);
    router.push('/settings');
  };

  return (
    <>
      {/* ── STICKY MOBILE TOP BAR (Only visible on screens < md) ── */}
      <header className="md:hidden sticky top-0 z-40 w-full h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3.5 flex items-center justify-between shadow-2xs select-none shrink-0">
        {/* Left: Hamburger Button & Logo */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Open navigation menu"
            className="h-9 w-9 rounded-xl border border-slate-200/90 bg-slate-50 flex items-center justify-center text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer active:scale-95 shadow-2xs"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            href="/schedule"
            prefetch={navPrefetch('/schedule', pathname)}
            className="flex items-center transition-opacity hover:opacity-90"
          >
            <PumpDeskLogo size="sm" />
          </Link>
        </div>

        {/* Right: Clock, Yard Badge & User Avatar */}
        <div className="flex items-center gap-2">
          <LiveTime className="text-[11px] font-medium text-slate-500" />

          {/* Quick Yard Pill */}
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-700 cursor-pointer hover:bg-slate-100 transition-colors"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
            <span className="truncate max-w-[90px]">{workspace.branches[0]?.code ?? workspace.monogram}</span>
          </button>

          {/* User Profile Avatar (Taps to open Settings) */}
          <button
            type="button"
            onClick={handleOpenSettings}
            title="Open settings"
            aria-label="Open settings"
            className="relative h-8.5 w-8.5 rounded-full bg-slate-900 border border-slate-800 text-white font-bold text-xs flex items-center justify-center shadow-2xs cursor-pointer hover:border-brand transition-all active:scale-95"
          >
            <span>{workspace.user.initials}</span>
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white" />
          </button>
        </div>
      </header>

      {/* ── MOBILE SLIDE-OVER DRAWER (SHEET) ── */}
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-[85vw] max-w-xs p-0 bg-white flex flex-col justify-between border-r border-slate-200 h-full overflow-hidden"
        >
          {/* ── Top Scrollable Area ── */}
          <div className="flex-1 overflow-y-auto">
            {/* Header: Brand & Close Button */}
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <Link
                href="/schedule"
                onClick={() => setIsOpen(false)}
                className="flex items-center"
              >
                <PumpDeskLogo size="md" />
              </Link>

              <ModalCloseButton
                onClick={() => setIsOpen(false)}
                aria-label="Close navigation menu"
              />
            </div>

            {/* Yard Selector */}
            <div className="p-3">
              <DropdownMenu
                open={isYardMenuOpen}
                onOpenChange={setIsYardMenuOpen}
              >
                <DropdownMenuTrigger className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 hover:bg-slate-100 transition-colors cursor-pointer text-left shadow-2xs outline-none">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-7 w-7 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {workspace.monogram}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-xs text-slate-900 truncate">
                        {workspace.companyName}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                        <ActiveBranchLine workspace={workspace} />
                      </p>
                    </div>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0 ml-1" />
                </DropdownMenuTrigger>

                <WorkspaceMenuContent workspace={workspace} onNavigate={() => setIsOpen(false)} />
              </DropdownMenu>
            </div>

            {/* ── NAVIGATION (Matches Desktop Exactly) ── */}
            <div className="px-3 py-2 space-y-1">
              {NAV_ITEMS.map((baseItem) => {
                const item = withBadge(baseItem, navCounts);
                const Icon = item.icon;
                const isActive = item.matchPrefix
                  ? pathname.startsWith(item.href)
                  : pathname === item.href;

                return (
                  <Link
                    key={item.title}
                    href={item.href}
                    prefetch={navPrefetch(item.href, pathname)}
                    onClick={() => setIsOpen(false)}
                    className={cn(
                      'w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-xs transition-all cursor-pointer text-left',
                      isActive
                        ? 'bg-brand-light text-brand font-semibold shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70',
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          isActive ? 'text-brand' : 'text-slate-400',
                        )}
                      />
                      <span className="truncate">{item.title}</span>
                    </div>

                    {/* Prominent Badges */}
                    {item.badge ? (
                      <span
                        className={cn(
                          'text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 transition-colors',
                          isActive
                            ? 'bg-brand text-white shadow-2xs'
                            : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* ── Bottom Dock: User Profile & Company Settings ── */}
          <div className="p-3 border-t border-slate-200 bg-slate-50/70 shrink-0">
            <div className="flex items-center justify-between">
              {/* User Identity */}
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative h-8.5 w-8.5 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {workspace.user.initials}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-xs text-slate-900 truncate">
                    {workspace.user.name}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {workspace.user.roleLabel}
                  </p>
                </div>
              </div>

              {/* Settings Action Button */}
              <button
                type="button"
                onClick={handleOpenSettings}
                title="Company Settings"
                className="h-8 w-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
