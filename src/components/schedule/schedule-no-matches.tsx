import { SearchX } from 'lucide-react';

import { Button } from '@/components/ui/button';

/** Under the board when the day has jobs but the search or filter hides them all, so it is not read as a free day. */
export function ScheduleNoMatches({ onClear }: { onClear: () => void }) {
  return (
    <div className="hidden w-full flex-col items-center justify-center rounded-xl border border-border bg-card p-8 text-center shadow-2xs md:flex">
      <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <SearchX className="size-6" />
      </span>
      <h3 className="text-base font-bold tracking-tight text-foreground">No matches on this day</h3>
      <p className="mt-1 text-xs text-muted-foreground">This day has jobs, but your search or filter hides them.</p>
      <Button variant="outline" onClick={onClear} className="mt-4 h-9 px-4 text-xs font-semibold">
        Show all jobs
      </Button>
    </div>
  );
}
