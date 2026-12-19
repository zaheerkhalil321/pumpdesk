"use client";

import Link from "next/link";
import { Layers, Truck } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface BranchNoPumpsStateProps {
  branchName: string;
  onShowAllBranches: () => void;
}

/**
 * The board for a branch that has no pumps yet: there are no lanes to book on, so say why and
 * point to the fix, instead of "Your schedule is clear".
 */
export function BranchNoPumpsState({ branchName, onShowAllBranches }: BranchNoPumpsStateProps) {
  return (
    <div className="flex w-full flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center shadow-2xs sm:p-10">
      <div className="mb-3 flex h-13 w-13 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 shadow-2xs">
        <Truck className="h-6 w-6 stroke-[1.8]" />
      </div>

      <h3 className="text-base font-bold tracking-tight text-slate-900">No pumps at {branchName} yet</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500">
        Jobs are booked on a pump. On the Pumps page, open a pump, click its Branch and pick {branchName}. Its
        lane then shows up here.
      </p>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <Button
          variant="outline"
          onClick={onShowAllBranches}
          className="h-9 gap-1.5 rounded-lg px-4 text-xs font-semibold"
        >
          <Layers className="h-3.5 w-3.5" />
          Show all branches
        </Button>
        <Link
          href="/pumps"
          className={cn(buttonVariants({ variant: "brand" }), "h-9 gap-1.5 rounded-lg px-4 text-xs font-semibold")}
        >
          <Truck className="h-3.5 w-3.5" />
          Go to Pumps
        </Link>
      </div>
    </div>
  );
}
