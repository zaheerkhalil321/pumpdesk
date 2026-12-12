'use client';

import { useEffect, useRef } from 'react';
import { Smartphone } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** The big button, and one automatic try to open the app as soon as the page loads. */
export function OpenInAppButton({ href }: { href: string }) {
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current) return;
    tried.current = true;
    window.location.href = href;
  }, [href]);

  return (
    <a href={href} className={cn(buttonVariants({ variant: 'brand', size: 'lg' }), 'h-14 w-full text-base font-semibold')}>
      <Smartphone className="size-5" />
      Open in PumpDesk
    </a>
  );
}
