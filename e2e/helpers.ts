import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";

/*
 * Helpers for end-to-end tests against the local Supabase stack. Sign-in codes
 * are read from Mailpit, the local mail catcher. The secret key used to clean
 * up test users stays in this Node process; it never reaches the browser.
 */

const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";

let status: { API_URL: string; SECRET_KEY: string } | undefined;
function localStack() {
  status ??= JSON.parse(execFileSync("pnpm", ["exec", "supabase", "status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] }).toString());
  return status!;
}

/** Deletes the auth users with these emails (and, by cascade, their data). */
export async function deleteUsers(emails: string[]) {
  const { API_URL, SECRET_KEY } = localStack();
  const headers = { apikey: SECRET_KEY, Authorization: `Bearer ${SECRET_KEY}` };
  const res = await fetch(`${API_URL}/auth/v1/admin/users?per_page=1000`, { headers });
  const { users } = (await res.json()) as { users: Array<{ id: string; email: string }> };
  for (const user of users.filter((u) => emails.includes(u.email))) {
    await fetch(`${API_URL}/auth/v1/admin/users/${user.id}`, { method: "DELETE", headers });
  }
}

export async function clearMailbox(email: string) {
  await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`, { method: "DELETE" });
}

export async function mailCount(email: string): Promise<number> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
  return ((await res.json()) as { messages: unknown[] }).messages.length;
}

/** Waits for the newest sign-in email to `email` and returns its 6-digit code. */
async function readCode(email: string): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
        const { messages } = (await res.json()) as { messages: Array<{ ID: string }> };
        if (!messages[0]) return undefined;
        const message = (await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json()) as { Text: string };
        code = message.Text.match(/\b\d{6}\b/)?.[0];
        return code;
      },
      { message: `sign-in code for ${email}`, timeout: 15_000 },
    )
    .toBeTruthy();
  return code!;
}

/** Full sign-in through the UI with the emailed code. */
export async function signIn(page: Page, email: string) {
  await clearMailbox(email);
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.getByText("we sent it a 6-digit code")).toBeVisible();
  await page.getByLabel("Code").fill(await readCode(email));
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `no horizontal scroll at 390 px on ${page.url()}`).toBe(0);
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

/**
 * Full-page screenshots for design review, at 390 px and 1280 px, saved to
 * e2e/screenshots/ (git-ignored). The page goes back to its own viewport after.
 */
export async function snapBoth(page: Page, name: string) {
  const original = page.viewportSize();
  for (const [width, height] of [
    [390, 844],
    [1280, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    await page.screenshot({ path: `e2e/screenshots/${name}-${width}.png`, fullPage: true, animations: "disabled" });
  }
  if (original) await page.setViewportSize(original);
}
