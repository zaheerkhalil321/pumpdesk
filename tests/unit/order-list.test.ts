import { describe, expect, it } from "vitest";

import { orderListArgs, ordersHref, parseOrderList, readOrderFilters } from "@/features/orders/order-list";

describe("the Orders list address", () => {
  it("reads back what it writes", () => {
    const filters = { tab: "Turned In", search: "Harbor & Sons", sort: "asc", page: 3 } as const;
    const href = ordersHref(filters);
    expect(href).toBe("/orders?status=turned_in&q=Harbor+%26+Sons&sort=asc&page=3");
    expect(readOrderFilters(Object.fromEntries(new URL(href, "http://x").searchParams))).toEqual(filters);
  });

  it("is plain for the plain list, and safe with anything odd", () => {
    const plain = { tab: "all", search: "", sort: "desc", page: 1 } as const;
    expect(ordersHref(plain)).toBe("/orders");
    expect(readOrderFilters({})).toEqual(plain);
    expect(readOrderFilters({ status: "nope", page: "-4", sort: "x", q: ["a", "b"] })).toEqual(plain);
    expect(readOrderFilters({ page: "2.5" }).page).toBe(1);
    expect(readOrderFilters({ q: "x".repeat(500) }).search).toHaveLength(100);
  });
});

describe("the database's answer", () => {
  it("asks for the right rows", () => {
    expect(orderListArgs({ tab: "needs_assignment", search: "a", sort: "asc", page: 3 })).toEqual({
      p_tab: "needs_assignment", p_search: "a", p_oldest_first: true, p_limit: 20, p_offset: 40,
    });
  });

  it("gives every tab its count", () => {
    const list = parseOrderList({ ids: ["b", "a"], found: 2, counts: { all: 9, pending: 1, turned_in: 4, needs_assignment: 2 } });
    expect(list.ids).toEqual(["b", "a"]);
    expect(list.statusCounts).toEqual({ Pending: 1, Confirmed: 0, "Turned In": 4, Reviewed: 0, Cancelled: 0 });
    expect([list.totalCount, list.found, list.needsAssignmentCount]).toEqual([9, 2, 2]);
    expect(() => parseOrderList(null)).toThrow();
  });
});
