import { chromium, expect, type BrowserContext, type Page } from "@playwright/test";

import { E2E_USERS, readFactors, readSessions, totpCode, writeSessions } from "./two-step";

/** Signs in as a real person would: the seeded password, then the code from the authenticator app. */
async function signIn(page: Page, email: string, password: string) {
  const factor = readFactors()[email];
  if (!factor) throw new Error(`No authenticator key for ${email}. Add the user to E2E_USERS in support/two-step.ts.`);

  await page.goto("/login");
  await page.getByPlaceholder("you@company.com").fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/mfa");
  await expect(page.getByRole("heading", { name: "Enter Your Code" })).toBeVisible();
  await page.getByLabel("6-Digit Code").fill(totpCode(factor.secret));
  await page.getByRole("button", { name: "Verify" }).click();

  // A device that can use Touch ID is offered it once, right after the code.
  const offer = page.getByRole("button", { name: "Not now" });
  await expect(offer.or(page.getByRole("heading", { name: "Schedule" }))).toBeVisible({ timeout: 15_000 });
  if (await offer.isVisible()) await offer.click();
  await page.waitForURL("**/schedule");
}

/** Signs every e2e user in once, before the specs, and keeps the sessions for login(). */
export async function saveSessions(baseURL: string, password: string) {
  const browser = await chromium.launch();
  const sessions: ReturnType<typeof readSessions> = {};
  await Promise.all(
    [...new Set(E2E_USERS)].map(async (email) => {
      const context = await browser.newContext({ baseURL });
      await signIn(await context.newPage(), email, password);
      sessions[email] = await context.cookies();
    }),
  );
  await browser.close();
  writeSessions(sessions);
}

/** Opens the schedule as this user, with the session made in global-setup. */
export async function login(page: Page, email: string) {
  const cookies = readSessions()[email];
  if (!cookies) throw new Error(`No session for ${email}. Set E2E_PASSWORD (the seeded local test password).`);
  const context: BrowserContext = page.context();
  await context.clearCookies();
  await context.addCookies(cookies);
  await page.goto("/schedule");
  await page.waitForURL("**/schedule");
}
