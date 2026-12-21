import { z } from 'zod';

import type { OrderItem } from '@/features/orders/types';
import { ORDER_STATUSES, type OrderStatus } from '@/features/orders/statuses';

/** Orders on one page of the list. */
export const ORDERS_PAGE_SIZE = 20;

export type OrderTab = 'all' | 'needs_assignment' | OrderStatus;

/** What the Orders list shows, kept in the page's address so Back, a refresh and a shared link keep it. */
export interface OrderListFilters {
  tab: OrderTab;
  search: string;
  sort: 'desc' | 'asc';
  page: number;
}

export interface OrderListPage {
  orders: OrderItem[];
  /** How many orders match the tab and the search. */
  found: number;
  /** Every order of the company, and how many each tab holds. */
  totalCount: number;
  statusCounts: Record<OrderStatus, number>;
  needsAssignmentCount: number;
}

const DB_TAB: Record<OrderTab, string> = {
  all: 'all',
  needs_assignment: 'needs_assignment',
  Pending: 'pending',
  Confirmed: 'confirmed',
  'Turned In': 'turned_in',
  Reviewed: 'reviewed',
  Cancelled: 'cancelled',
};
const TAB_BY_PARAM = new Map(Object.entries(DB_TAB).map(([tab, param]) => [param, tab as OrderTab]));

type Param = string | string[] | undefined;
const one = (value: Param) => (typeof value === 'string' ? value : '');

/** Reads the filters from the address. Anything odd falls back to the plain list. */
export function readOrderFilters(params: Record<string, Param>): OrderListFilters {
  const page = Number(one(params.page));
  return {
    tab: TAB_BY_PARAM.get(one(params.status)) ?? 'all',
    search: one(params.q).slice(0, 100),
    sort: one(params.sort) === 'asc' ? 'asc' : 'desc',
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** The address of a list; the usual choices are left out of it. */
export function ordersHref({ tab, search, sort, page }: OrderListFilters): string {
  const query = new URLSearchParams();
  if (tab !== 'all') query.set('status', DB_TAB[tab]);
  if (search.trim()) query.set('q', search.trim());
  if (sort !== 'desc') query.set('sort', sort);
  if (page > 1) query.set('page', String(page));
  const text = query.toString();
  return text ? `/orders?${text}` : '/orders';
}

const answerSchema = z.object({
  ids: z.array(z.string()),
  found: z.number(),
  counts: z.record(z.string(), z.number()),
});

/** The database's answer (list_orders, migration 0059): the ids of the page in order, and the counts. */
export function parseOrderList(answer: unknown) {
  const { ids, found, counts } = answerSchema.parse(answer);
  return {
    ids,
    found,
    totalCount: counts.all ?? 0,
    statusCounts: Object.fromEntries(ORDER_STATUSES.map((s) => [s, counts[DB_TAB[s]] ?? 0])) as Record<OrderStatus, number>,
    needsAssignmentCount: counts.needs_assignment ?? 0,
  };
}

/** What list_orders takes for these filters. */
export function orderListArgs({ tab, search, sort, page }: OrderListFilters) {
  return {
    p_tab: DB_TAB[tab],
    p_search: search,
    p_oldest_first: sort === 'asc',
    p_limit: ORDERS_PAGE_SIZE,
    p_offset: (page - 1) * ORDERS_PAGE_SIZE,
  };
}
