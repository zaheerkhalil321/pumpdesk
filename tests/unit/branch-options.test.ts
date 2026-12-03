import { describe, expect, it } from "vitest";

import { pickableBranches, toBranchOptions } from "@/features/fleet/mappers";

const options = toBranchOptions([
  { id: "b1", name: "Warren HQ", is_active: true },
  { id: "b2", name: "Camden", is_active: false },
]);

describe("branch options", () => {
  it("flags a switched-off branch with an Inactive badge", () => {
    expect(options[0]).toEqual({ value: "b1", label: "Warren HQ" });
    expect(options[1]).toMatchObject({ value: "b2", label: "Camden", inactive: true, badge: "Inactive" });
  });

  it("offers only active branches, plus the one already chosen", () => {
    expect(pickableBranches(options, null).map((b) => b.value)).toEqual(["b1"]);
    expect(pickableBranches(options, "b2").map((b) => b.value)).toEqual(["b1", "b2"]);
  });
});
