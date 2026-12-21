import { describe, expect, it } from "vitest";

import { navPrefetch } from "@/components/layout/nav-prefetch";

describe("navPrefetch", () => {
  it("gets the whole schedule ready from every other page", () => {
    expect(navPrefetch("/schedule", "/orders")).toBe(true);
    expect(navPrefetch("/schedule", "/schedule/new")).toBe(true);
  });

  it("does nothing extra on the schedule itself or for other pages", () => {
    expect(navPrefetch("/schedule", "/schedule")).toBeNull();
    expect(navPrefetch("/orders", "/schedule")).toBeNull();
  });
});
