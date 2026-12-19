import { describe, expect, it, vi } from "vitest";

import { hrefWithEdit } from "@/hooks/use-edit-in-url";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(), useSearchParams: vi.fn() }));

describe("hrefWithEdit", () => {
  it("adds the edit step and keeps the board the order was opened from", () => {
    expect(hrefWithEdit("/orders/ORD-1", "from=schedule&boardDate=2026-12-19", true)).toBe(
      "/orders/ORD-1?from=schedule&boardDate=2026-12-19&edit=1",
    );
    expect(hrefWithEdit("/orders/ORD-1", "", true)).toBe("/orders/ORD-1?edit=1");
  });

  it("takes only the edit step away", () => {
    expect(hrefWithEdit("/orders/ORD-1", "from=schedule&edit=1", false)).toBe("/orders/ORD-1?from=schedule");
    expect(hrefWithEdit("/orders/ORD-1", "edit=1", false)).toBe("/orders/ORD-1");
  });
});
