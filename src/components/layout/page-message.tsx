import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

interface PageMessageProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** What to do next: one or two buttons. */
  actions: ReactNode;
  /** Takes the whole screen, for a page outside the dashboard's frame. */
  fullScreen?: boolean;
}

/** A page that has nothing to show: it went wrong, or it does not exist. */
export function PageMessage({ icon: Icon, title, description, actions, fullScreen = false }: PageMessageProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-16 text-center', fullScreen ? 'min-h-screen bg-muted' : 'min-h-[60vh]')}>
      <span className="mb-4 flex size-12 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h1 className="text-lg font-bold tracking-tight text-foreground">{title}</h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{actions}</div>
    </div>
  );
}
