import { notFound } from 'next/navigation';

import { getContact, listCustomerOptions } from '@/features/crm/server/queries';
import { listContactNotificationRows } from '@/features/notifications/server/queries';
import { requireSession } from '@/server/session';
import { ContactDetailView } from './contact-detail-view';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ContactDetailPage({ params }: PageProps) {
  const { id } = await params;
  const [contact, customerOptions, notificationRows, session] = await Promise.all([
    getContact(id),
    listCustomerOptions(),
    listContactNotificationRows(id),
    requireSession(),
  ]);
  if (!contact) notFound();
  return (
    <ContactDetailView
      contact={contact}
      customerOptions={customerOptions}
      notificationRows={notificationRows}
      canEditNotifications={['owner', 'admin', 'dispatcher', 'office'].includes(session.role)}
    />
  );
}
