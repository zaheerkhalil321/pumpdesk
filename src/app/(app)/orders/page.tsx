import { redirect } from 'next/navigation';

import { OrdersDirectory } from '@/components/orders/orders-directory';
import { ordersHref, ORDERS_PAGE_SIZE, readOrderFilters } from '@/features/orders/order-list';
import { listOrders } from '@/features/orders/server/queries';

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = readOrderFilters(await searchParams);
  const list = await listOrders(filters);
  // A page past the end, e.g. after orders were deleted: show the last one there is.
  const lastPage = Math.max(1, Math.ceil(list.found / ORDERS_PAGE_SIZE));
  if (filters.page > lastPage) redirect(ordersHref({ ...filters, page: lastPage }));
  return <OrdersDirectory filters={filters} list={list} />;
}
