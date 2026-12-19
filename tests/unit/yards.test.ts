import { describe, expect, it } from "vitest";

import { createYardSchema, updateYardSchema } from "@/features/yards/schemas";

const branchId = "b0000000-0000-4000-8000-000000000001";
const point = { latitude: 44.1197918, longitude: -69.2477954 };

describe("yard schemas", () => {
  it("trims the name and address", () => {
    const yard = createYardSchema.parse({ branchId, name: "  Yard #1 ", address: " 54 Montgomery Ave, Warren, ME 04864 ", ...point });
    expect(yard).toEqual({ branchId, name: "Yard #1", address: "54 Montgomery Ave, Warren, ME 04864", ...point });
  });

  it("needs the address picked from Google (a map point) for a new yard", () => {
    const typed = createYardSchema.safeParse({ branchId, name: "Randy's", address: "Randy's yard, Warren" });
    expect(typed.success).toBe(false);
    if (!typed.success) expect(typed.error.issues.some((i) => i.path[0] === "address")).toBe(true);
    expect(createYardSchema.safeParse({ branchId, name: "Yard", address: "54 Montgomery Ave", latitude: 44.1 }).success).toBe(false);
  });

  it("lets an old yard without a point be turned off", () => {
    const id = "e1000000-0000-4000-8000-000000000101";
    expect(updateYardSchema.safeParse({ id, branchId, name: "Old", address: "54 Montgomery Ave", isActive: false, latitude: null, longitude: null }).success).toBe(true);
  });

  it("needs a name and a full address", () => {
    expect(createYardSchema.safeParse({ branchId, name: "", address: "54 Montgomery Ave" }).success).toBe(false);
    expect(createYardSchema.safeParse({ branchId, name: "Yard #1", address: "54" }).success).toBe(false);
  });

  it("needs the branch the yard sits under", () => {
    expect(createYardSchema.safeParse({ name: "Yard #1", address: "54 Montgomery Ave, Warren" }).success).toBe(false);
    expect(createYardSchema.safeParse({ branchId: "", name: "Yard #1", address: "54 Montgomery Ave, Warren" }).success).toBe(false);
  });

  it("takes an id and an active flag when updating", () => {
    const id = "e1000000-0000-4000-8000-000000000101";
    expect(updateYardSchema.safeParse({ id, branchId, name: "Yard #2", address: "1225 Burkettville Road", isActive: false }).success).toBe(true);
    expect(updateYardSchema.safeParse({ id: "x", branchId, name: "Yard #2", address: "1225 Burkettville Road", isActive: true }).success).toBe(false);
  });
});
