import Link from 'next/link';
import { SearchX } from 'lucide-react';

import { PageMessage } from '@/components/layout/page-message';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return (
    <PageMessage
      icon={SearchX}
      title="Page not found"
      description="The link may be wrong or out of date."
      actions={
        <Link href="/schedule" className={buttonVariants()}>
          Go to PumpDesk
        </Link>
      }
      fullScreen
    />
  );
}
