import { notFound } from 'next/navigation';

import { requireSession } from '@/server/session';
import { countCustomerOrders, getCustomer, listCustomerOptions } from '@/features/crm/server/queries';
import { CustomerDetailView } from './customer-detail-view';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CustomerDetailPage({ params }: PageProps) {
  const { id } = await params;
  const [customer, session, orderCount, customerOptions] = await Promise.all([
    getCustomer(id),
    requireSession(),
    countCustomerOrders(id),
    listCustomerOptions(),
  ]);
  if (!customer) notFound();
  return (
    <CustomerDetailView
      customer={customer}
      canDelete={session.role === 'owner' || session.role === 'admin'}
      orderCount={orderCount}
      otherCustomers={customerOptions.filter((c) => c.value !== id).map((c) => ({ id: c.value, name: c.label }))}
    />
  );
}
