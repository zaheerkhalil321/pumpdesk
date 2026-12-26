import { test, expect } from "@playwright/test";

import { login } from "./support/login";

test.describe("Dispatch Control Tower Smoke Tests", () => {
  test.beforeEach(async ({ page }) => {
    const email = process.env.E2E_EMAIL;
    if (!email) throw new Error("Set E2E_EMAIL and E2E_PASSWORD (a seeded local user).");
    await login(page, email);
  });

  test("Schedule page loads with Midcoast Pumping branding and rig lanes", async ({ page }) => {
    await page.goto("/schedule");
    await expect(page).toHaveTitle(/PumpDesk/i);
    await expect(page.getByText("Midcoast Concrete Pumping").first()).toBeVisible();
    // Lanes come from the real pumps in the database (seeded pump 01).
    await expect(page.getByText("Putzmeister 34Z").first()).toBeVisible();
    await expect(page.getByText("Orders", { exact: true }).first()).toBeVisible();
  });

  test("Customers directory navigation works", async ({ page }) => {
    await page.goto("/customers");
    await expect(page.getByRole("heading", { name: "Customers" })).toBeVisible();
    await expect(page.getByText("Turner Construction").first()).toBeVisible();
  });
});
