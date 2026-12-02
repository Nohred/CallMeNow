import { expect, test } from "@playwright/test";
import { clearMailbox, collectErrors, deleteUsers, expectNoHorizontalScroll, mailCount, signIn, snapBoth } from "./helpers";

/*
 * Phase 2 end to end: closed sign-up, code sign-in, profile with time zone,
 * single-use invite, pairing, and "delete my account". Uses the two
 * allowlisted test emails from supabase/seed.sql.
 */

const ANA = "ana@e2e.test";
const BEN = "ben@e2e.test";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await deleteUsers([ANA, BEN]);
});

test.afterAll(async () => {
  await deleteUsers([ANA, BEN]);
});

test("private pages need a session", async ({ page }) => {
  for (const path of ["/home", "/welcome", "/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});

test("emails outside the allowlist cannot sign up, and the form does not say so", async ({ page }) => {
  const stranger = "stranger@e2e.test";
  await clearMailbox(stranger);
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(stranger);
  await page.getByRole("button", { name: "Send me a code" }).click();
  // Same answer as for an allowlisted email: no account enumeration.
  await expect(page.getByText("we sent it a 6-digit code")).toBeVisible();
  await page.getByLabel("Code").fill("123456");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That code is wrong or has expired.")).toBeVisible();
  // No email was sent and no account exists.
  expect(await mailCount(stranger)).toBe(0);
  await page.goto("/home");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("two people sign in, pair up with a one-time code, and can delete their accounts", async ({ browser }) => {
  test.setTimeout(120_000);
  const anaContext = await browser.newContext({ timezoneId: "America/Mexico_City" });
  const benContext = await browser.newContext({ timezoneId: "Europe/Amsterdam" });
  const ana = await anaContext.newPage();
  const ben = await benContext.newPage();
  const anaErrors = collectErrors(ana);
  const benErrors = collectErrors(ben);

  // ── Ana: sign in, set up, start a couple ──
  await signIn(ana, ANA);
  await expect(ana).toHaveURL(/\/welcome$/, { timeout: 20_000 });
  await expect(ana.getByRole("heading", { name: "Set up CallMeNow" })).toBeVisible();
  // First visit: the picker suggests the device zone.
  await expect(ana.getByLabel("Your time zone")).toHaveValue("America/Mexico_City");
  await ana.getByLabel("Your name").fill("Ana");
  await ana.getByRole("button", { name: "Continue" }).click();
  await expect(ana.getByText("Changed your name from ana to Ana and time zone from UTC to America/Mexico_City.")).toBeVisible();
  await expectNoHorizontalScroll(ana);

  await ana.getByRole("button", { name: "Create an invite code" }).click();
  const code = (await ana.getByTestId("invite-code").textContent())!.trim();
  expect(code).toMatch(/^[0-9A-Z]{5}(-[0-9A-Z]{5}){3}-[0-9A-Z]{6}$/);
  await expectNoHorizontalScroll(ana);
  await snapBoth(ana, "welcome-invite");

  // ── Ben: sign in, set up, try a wrong code, then join ──
  await signIn(ben, BEN);
  await expect(ben).toHaveURL(/\/welcome$/, { timeout: 20_000 });
  await ben.getByLabel("Your name").fill("Ben");
  await ben.getByLabel("Your time zone").selectOption("Europe/Amsterdam");
  await ben.getByRole("button", { name: "Continue" }).click();
  await expect(ben.getByText(/Changed your name from ben to Ben/)).toBeVisible();

  await ben.getByLabel("Invite code").fill("hello");
  await ben.getByRole("button", { name: "Join" }).click();
  await expect(ben.getByText("An invite code has 26 letters and digits.")).toBeVisible();

  await ben.getByLabel("Invite code").fill("Z".repeat(26));
  await ben.getByRole("button", { name: "Join" }).click();
  await expect(ben.getByText("This invite code is not valid.")).toBeVisible();

  // Typed loosely: lower case, spaces instead of dashes.
  await ben.getByLabel("Invite code").fill(code.toLowerCase().replace(/-/g, " "));
  await ben.getByRole("button", { name: "Join" }).click();
  await expect(ben).toHaveURL(/\/home$/);
  await expect(ben.getByRole("heading", { name: "Ben & Ana" })).toBeVisible();
  // Never a hand-written offset: 7 h in winter, 8 h in summer.
  await expect(ben.getByTestId("time-difference")).toHaveText(/^Ana is (7|8) hours behind you\.$/);
  await expect(ben.getByRole("heading", { name: "Your week is still a blank page" })).toBeVisible();
  await expectNoHorizontalScroll(ben);
  await snapBoth(ben, "home-empty");

  // ── Ana's waiting page notices on its own ──
  await expect(ana).toHaveURL(/\/home$/, { timeout: 20_000 });
  await expect(ana.getByRole("heading", { name: "Ana & Ben" })).toBeVisible();
  await expect(ana.getByTestId("time-difference")).toHaveText(/^Ben is (7|8) hours ahead of you\.$/);

  // ── Settings show the partner ──
  await ben.goto("/settings");
  await expect(ben.getByTestId("partner")).toContainText("Ana");
  await expect(ben.getByTestId("partner")).toContainText("Mexico");
  await expectNoHorizontalScroll(ben);
  await snapBoth(ben, "settings");

  // ── Ben deletes his account: preview first (dry run), then confirm ──
  await ben.getByRole("button", { name: "Delete my account…" }).click();
  await expect(ben.getByTestId("delete-preview")).toContainText("Would permanently delete your account");
  await expect(ben.getByTestId("delete-preview")).toContainText("Ana keeps their own data.");
  await ben.getByRole("button", { name: "Delete everything" }).click();
  await expect(ben.getByText("Type delete to confirm.")).toBeVisible();
  await ben.getByLabel("Type delete to confirm").fill("delete");
  await ben.getByRole("button", { name: "Delete everything" }).click();
  await expect(ben).toHaveURL(/\/$/);
  await ben.goto("/home");
  await expect(ben).toHaveURL(/\/sign-in$/);

  // ── Ana is back to waiting for a partner ──
  await ana.goto("/settings");
  await expect(ana.getByRole("button", { name: "Create a new code" })).toBeVisible();
  await ana.goto("/home");
  await expect(ana).toHaveURL(/\/welcome$/);

  // ── Sign out ──
  await ana.goto("/settings");
  await ana.getByRole("button", { name: "Sign out" }).click();
  await expect(ana).toHaveURL(/\/sign-in$/);
  await ana.goto("/settings");
  await expect(ana).toHaveURL(/\/sign-in$/);

  expect(anaErrors, "no console errors for Ana").toEqual([]);
  expect(benErrors, "no console errors for Ben").toEqual([]);

  await anaContext.close();
  await benContext.close();
});
