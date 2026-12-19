'use client';

import { useEffect } from 'react';
import { CircleAlert } from 'lucide-react';

import { PageMessage } from '@/components/layout/page-message';
import { Button } from '@/components/ui/button';

interface PageErrorProps {
  error: unknown;
  /** Loads the page again, from the server. */
  retry: () => void;
  fullScreen?: boolean;
}

/** What an error.tsx shows: plain words and a way to load the page again. */
export function PageError({ error, retry, fullScreen }: PageErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <PageMessage
      icon={CircleAlert}
      title="This page did not load"
      description="Check your internet connection and try again. Nothing you saved is lost."
      actions={
        <Button type="button" onClick={() => retry()}>
          Try again
        </Button>
      }
      fullScreen={fullScreen}
    />
  );
}
