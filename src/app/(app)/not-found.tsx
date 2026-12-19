import Link from 'next/link';
import { SearchX } from 'lucide-react';

import { PageMessage } from '@/components/layout/page-message';
import { buttonVariants } from '@/components/ui/button';

/** An order, customer or contact that does not exist, or was deleted. */
export default function AppNotFound() {
  return (
    <PageMessage
      icon={SearchX}
      title="We could not find that"
      description="It may have been deleted, or the link is wrong."
      actions={
        <Link href="/schedule" className={buttonVariants()}>
          Go to the schedule
        </Link>
      }
    />
  );
}
