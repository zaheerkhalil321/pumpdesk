import { describe, expect, it } from "vitest";

import { renderNotificationText, type NotificationTextData } from "@/features/notifications/templates";
import { CONFIRMATION_TOKEN_PATTERN, confirmationBaseUrl, confirmationUrl } from "@/features/confirmations/link";
import { guardRoute } from "@/lib/auth/guard";

const data: NotificationTextData = {
  recipientName: "Dave",
  companyName: "Midcoast Concrete Pumping",
  jobNumber: "ORD-1011",
  timezone: "America/New_York",
  scheduledStart: "2026-12-05T13:00:00Z",
  siteLabel: "24 Main St, Rockland, ME",
  operatorName: null,
  operatorPhone: null,
  yardsPumped: null,
  pumpHours: null,
};

describe("confirmation request text", () => {
  it("uses Jessie's wording with the link whole and an opt-out line", () => {
    const link = "https://app.example.com/c/" + "a".repeat(43);
    expect(renderNotificationText("confirmation_request", { ...data, confirmationLink: link })).toBe(
      `Hi Dave, please confirm your concrete pour with Midcoast Concrete Pumping for Sat, Dec 5 at 8:00 AM. ` +
        `Review the job details and confirm here: ${link} Reply STOP to opt out.`,
    );
  });

  it("is not sent without a link", () => {
    expect(renderNotificationText("confirmation_request", data)).toBeNull();
  });
});

describe("confirmation links", () => {
  it("prefer the company's own domain, then the Vercel production domain", () => {
    expect(confirmationBaseUrl({ PUBLIC_APP_URL: "https://app.midcoast.com/" })).toBe("https://app.midcoast.com");
    expect(confirmationBaseUrl({ VERCEL_PROJECT_PRODUCTION_URL: "pumpdesk-xi.vercel.app" })).toBe(
      "https://pumpdesk-xi.vercel.app",
    );
    expect(confirmationBaseUrl({})).toBeNull();
    expect(confirmationUrl("https://a.com", "tok")).toBe("https://a.com/c/tok");
  });

  it("accept only tokens shaped like the database makes them", () => {
    expect(CONFIRMATION_TOKEN_PATTERN.test("A".repeat(43))).toBe(true);
    expect(CONFIRMATION_TOKEN_PATTERN.test("short")).toBe(false);
    expect(CONFIRMATION_TOKEN_PATTERN.test("a".repeat(42) + "/")).toBe(false);
  });

  it("open without signing in, while /customers still needs a sign-in", () => {
    expect(guardRoute("/c/" + "A".repeat(43), null)).toBe("allow");
    expect(guardRoute("/customers", null)).toBe("login");
  });
});
