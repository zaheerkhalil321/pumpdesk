import { describe, expect, it } from "vitest";

import { customerChoices, findSameNameCustomer } from "@/features/crm/duplicates";

const first = { id: "c1", name: "Accurate Concrete", contacts: [{ name: "Alex Morgan" }], sites: [] };
const second = { id: "c2", name: "accurate  concrete ", contacts: [], sites: [{ address: "3 Main St, Camden, ME" }] };
const other = { id: "c3", name: "Harbor Builders", contacts: [{ name: "Sam Lee" }], sites: [] };

describe("customer duplicates", () => {
  it("finds a customer with the same name, ignoring case, spaces and the customer being edited", () => {
    expect(findSameNameCustomer("ACCURATE concrete", [first, other])?.id).toBe("c1");
    expect(findSameNameCustomer("Accurate Concrete", [first], "c1")).toBeNull();
    expect(findSameNameCustomer("Pine Tree", [first, other])).toBeNull();
  });

  it("keys picker options by id and tells same-named customers apart", () => {
    expect(customerChoices([first, second, other])).toEqual([
      { value: "c1", label: "Accurate Concrete · Alex Morgan" },
      { value: "c2", label: "accurate  concrete · 3 Main St, Camden, ME" },
      { value: "c3", label: "Harbor Builders" },
    ]);
  });
});

describe("customer choices for an inactive customer", () => {
  it("marks a customer kept only for an existing order as inactive", () => {
    expect(customerChoices([{ id: "c9", name: "Old Co", inactive: true }])).toEqual([
      { value: "c9", label: "Old Co", badge: "Inactive", badgeClassName: expect.stringContaining("amber") },
    ]);
  });
});
