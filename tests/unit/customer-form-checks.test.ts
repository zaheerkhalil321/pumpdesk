import { describe, expect, it } from "vitest";

import { addressProblems, repeatedEmails } from "@/features/crm/form-checks";

const empty = { line1: "", city: "", state: "", postalCode: "" };

describe("customer form checks", () => {
  it("leaves an empty address alone and accepts a full US one", () => {
    expect(addressProblems(empty)).toEqual({});
    expect(addressProblems({ line1: "18 Main St", city: "Rockland", state: "me", postalCode: "04841" })).toEqual({});
    expect(addressProblems({ ...empty, city: "Rockland", state: "ME", postalCode: "04841-1234" })).toEqual({});
  });

  it("asks for a state once any part is filled in, and a real 5-digit ZIP", () => {
    expect(addressProblems({ ...empty, city: "Lahore", postalCode: "54000" })).toEqual({ state: "Add the state" });
    expect(addressProblems({ ...empty, city: "Rockland", state: "XX" })).toEqual({ state: "Use a US state, e.g. ME" });
    expect(addressProblems({ ...empty, city: "Rockland", state: "ME", postalCode: "4841" })).toEqual({
      postalCode: "Enter a 5-digit ZIP",
    });
  });

  it("flags an email listed twice, whatever the case", () => {
    expect(repeatedEmails(["a@x.com", " A@X.com", "", "b@x.com", "a@x.com"])).toEqual([1, 4]);
    expect(repeatedEmails(["a@x.com", "b@x.com"])).toEqual([]);
  });
});
