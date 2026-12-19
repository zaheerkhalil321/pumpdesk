'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Building2, Layers, Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';

import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import type { Workspace } from '@/features/branches/types';
import { BranchTime, LiveTime } from '@/components/layout/branch-clock';

const ROW_CLASS =
  'flex items-center gap-2.5 p-2 rounded-lg cursor-pointer text-xs text-slate-600 hover:bg-slate-100/60 hover:text-slate-900';
/** The branch the board shows: a light wash of the company color instead of a tick. */
const SELECTED_ROW_CLASS =
  'cursor-default bg-brand-light/50 ring-1 ring-inset ring-brand-border/60 hover:bg-brand-light/50 hover:text-slate-600';

/** Where the branch menu sends people: Settings > Company > Branches. */
export const BRANCHES_SETTINGS_HREF = '/settings?tab=company&section=branches';

/** The line under the company name: the main branch, or a nudge to add one. */
export function mainBranchLabel(workspace: Workspace): string {
  return workspace.branches[0]?.name ?? 'Add your main branch';
}

/** The branch the schedule board shows now, from ?branch=; null for the main branch or all branches. */
function useBoardBranch(workspace: Workspace): Workspace['branches'][number] | null {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  if (!pathname?.startsWith('/schedule')) return null;
  const id = searchParams.get('branch');
  return workspace.branches.find((b) => b.id === id) ?? null;
}

/**
 * The line under the company name: the branch the board shows (or the main branch) and its live
 * local time, e.g. "Bangor · 11:33 AM".
 */
export function ActiveBranchLine({ workspace }: { workspace: Workspace }) {
  const picked = useBoardBranch(workspace);
  return (
    <>
      <span className="truncate">{picked?.name ?? mainBranchLabel(workspace)}</span>
      <LiveTime
        timezone={picked?.timezone}
        className="shrink-0 before:mx-0.5 before:text-slate-300 before:content-['·']"
      />
    </>
  );
}

/**
 * The company's active branches, main one first. Picking one opens the schedule board for that
 * branch (keeping the day and view when the board is already open); "Manage branches" opens Settings.
 */
export function WorkspaceMenuContent({ workspace, onNavigate }: { workspace: Workspace; onNavigate?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const onBoard = pathname?.startsWith('/schedule') ?? false;
  const multiBranch = workspace.branches.length > 1;
  // The branch the board shows now; "all" when none is picked.
  const activeBranch = onBoard ? (searchParams.get('branch') ?? 'all') : null;

  const openBranches = () => {
    onNavigate?.();
    router.push(BRANCHES_SETTINGS_HREF);
  };

  const openBoard = (branchId: string) => {
    onNavigate?.();
    const query = new URLSearchParams(onBoard ? searchParams.toString() : '');
    if (branchId === 'all' || !multiBranch) query.delete('branch');
    else query.set('branch', branchId);
    const qs = query.toString();
    router.push(qs ? `/schedule?${qs}` : '/schedule');
  };

  return (
    <DropdownMenuContent align="start" className="w-72 p-1.5 rounded-xl shadow-lg border-slate-200">
      <DropdownMenuLabel className="text-[11px] font-semibold text-slate-400 px-2 py-1">
        {workspace.companyName}
      </DropdownMenuLabel>
      {workspace.branches.length === 0 && (
        <p className="px-2 py-2 text-xs text-slate-500">No branches yet.</p>
      )}
      {multiBranch && (
        <DropdownMenuItem
          onClick={() => openBoard('all')}
          aria-current={activeBranch === 'all' || undefined}
          className={cn(ROW_CLASS, activeBranch === 'all' && SELECTED_ROW_CLASS)}
        >
          <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-500">
            <Layers className="h-3.5 w-3.5" />
          </span>
          <span
            className={cn('min-w-0 flex-1 truncate font-semibold text-slate-900', activeBranch === 'all' && 'text-brand')}
          >
            All branches
          </span>
        </DropdownMenuItem>
      )}
      {workspace.branches.map((branch) => (
        <DropdownMenuItem
          key={branch.id}
          onClick={() => openBoard(branch.id)}
          aria-current={(multiBranch && activeBranch === branch.id) || undefined}
          className={cn(ROW_CLASS, multiBranch && activeBranch === branch.id && SELECTED_ROW_CLASS)}
        >
          <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-md border border-brand/20 bg-brand-light px-1 text-[10px] font-bold text-brand">
            {branch.code}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                'block truncate font-semibold text-slate-900',
                multiBranch && activeBranch === branch.id && 'text-brand',
              )}
            >
              {branch.name}
            </span>
            <span className="block truncate text-[11px] text-slate-500">
              {[branch.place, branch.isHq ? 'Main HQ' : ''].filter(Boolean).join(' • ') || 'No address yet'}
            </span>
          </span>
          <BranchTime timezone={branch.timezone} />
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator className="my-1" />
      <DropdownMenuItem
        onClick={openBranches}
        className="flex items-center gap-2 p-2 rounded-lg cursor-pointer text-xs text-brand font-medium hover:bg-brand-light"
      >
        {workspace.branches.length === 0 ? <Building2 className="h-3.5 w-3.5" /> : <Settings2 className="h-3.5 w-3.5" />}
        {workspace.branches.length === 0 ? 'Add a branch' : 'Manage branches'}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}
