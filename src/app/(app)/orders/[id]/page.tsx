import { notFound } from 'next/navigation';

import { OrderDetailView } from './order-detail-view';
import { listOrderDeliveries } from '@/features/notifications/server/queries';
import { getOrder, getOrderFormOptions } from '@/features/orders/server/queries';
import { requireSession } from '@/server/session';
import { getOrderConfirmation } from '@/features/confirmations/server/queries';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}

export default async function OrderDetailPage({ params, searchParams }: PageProps) {
  const [{ id }, { from }] = await Promise.all([params, searchParams]);
  const [order, deliveries, session] = await Promise.all([getOrder(id), listOrderDeliveries(id), requireSession()]);
  if (!order) notFound();
  // The order's own customer stays pickable even if it was made inactive after booking.
  const [options, confirmation] = await Promise.all([
    getOrderFormOptions([order.customerId]),
    getOrderConfirmation(order.jobId),
  ]);
  return (
    <OrderDetailView
      key={`${order.id}-${order.version}`}
      order={order}
      options={options}
      deliveries={deliveries}
      cameFromSchedule={from === 'schedule'}
      canDelete={session.role === 'owner' || session.role === 'admin'}
      confirmation={confirmation}
      timezone={session.timezone}
    />
  );
}
