import { execFileSync } from "node:child_process";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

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

/** Waits for an email to `email` whose subject contains `subject`; returns its subject and text. */
export async function findMail(email: string, subject: string): Promise<{ Subject: string; Text: string; HTML: string }> {
  let found: { Subject: string; Text: string; HTML: string } | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
        const { messages } = (await res.json()) as { messages: Array<{ ID: string; Subject: string }> };
        const hit = messages.find((m) => m.Subject.includes(subject));
        if (!hit) return false;
        found = (await (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json()) as typeof found;
        return true;
      },
      { message: `email "${subject}" to ${email}`, timeout: 15_000 },
    )
    .toBe(true);
  return found!;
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
  // Generous timeouts: several two-person specs sign in at once against one server.
  await expect(page.getByText("we sent it a 6-digit code")).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Code").fill(await readCode(email));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/sign-in$/, { timeout: 20_000 });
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

// ─── Couples for feature specs ───────────────────────────────────────────────

/** Runs SQL as the local superuser (test fixtures only; never against the hosted project). */
export function sql(query: string): string {
  return execFileSync("docker", ["exec", "-i", "supabase_db_CallMeNow", "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"], {
    input: query,
  }).toString();
}

async function admin(path: string, init: RequestInit = {}) {
  const { API_URL, SECRET_KEY } = localStack();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      apikey: SECRET_KEY,
      Authorization: `Bearer ${SECRET_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...init.headers,
    },
  });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function userId(email: string): Promise<string> {
  const { users } = (await admin("/auth/v1/admin/users?per_page=1000")) as { users: Array<{ id: string; email: string }> };
  const user = users.find((u) => u.email === email);
  if (!user) throw new Error(`no user ${email}`);
  return user.id;
}

export interface Partner {
  email: string;
  name: string;
  timeZone: string;
  page: Page;
  id: string;
}

/**
 * Two signed-in people already paired (pairing itself is covered by
 * pairing.spec.ts). Each gets a browser context in their own time zone.
 * Emails come from seed.sql: `${spec}-a|b-${project}@e2e.test`.
 */
export async function setupCouple(
  browser: Browser,
  spec: string,
  project: string,
  people: { a: { name: string; timeZone: string }; b: { name: string; timeZone: string } },
): Promise<{ a: Partner; b: Partner; emails: string[]; close: () => Promise<void> }> {
  const emails = [`${spec}-a-${project}@e2e.test`, `${spec}-b-${project}@e2e.test`];
  await deleteUsers(emails);
  const contexts: BrowserContext[] = [];
  const signedIn: Partner[] = [];
  for (const [i, who] of [people.a, people.b].entries()) {
    const context = await browser.newContext({ timezoneId: who.timeZone });
    contexts.push(context);
    const page = await context.newPage();
    await signIn(page, emails[i]!);
    await expect(page).toHaveURL(/\/welcome$/, { timeout: 20_000 });
    signedIn.push({ email: emails[i]!, name: who.name, timeZone: who.timeZone, page, id: await userId(emails[i]!) });
  }
  const ids = signedIn.map((p) => `'${p.id}'`).join(", ");
  sql(`
    with c as (insert into public.couples default values returning id)
    update public.profiles set couple_id = (select id from c) where id in (${ids});
    ${signedIn.map((p) => `update public.profiles set display_name = '${p.name}', timezone = '${p.timeZone}' where id = '${p.id}';`).join("\n")}
  `);
  return {
    a: signedIn[0]!,
    b: signedIn[1]!,
    emails,
    close: async () => {
      for (const c of contexts) await c.close();
      await deleteUsers(emails);
    },
  };
}

/** Writes a typical week straight to the database: [weekday 0–6, startHour, endHour, status]. */
export async function seedWeek(user: Partner, blocks: Array<[number, number, number, "busy" | "sleep" | "free"]>) {
  await admin(`/rest/v1/availability_rules?user_id=eq.${user.id}`, { method: "DELETE" });
  const rows = [];
  for (let d = 0; d < 7; d++) {
    const day = blocks.filter((b) => b[0] === d).sort((x, y) => x[1] - y[1]);
    let cursor = 0;
    for (const [, from, to, status] of day) {
      if (from > cursor) rows.push({ user_id: user.id, weekday: d, start_min: cursor * 60, end_min: from * 60, status: "free" });
      rows.push({ user_id: user.id, weekday: d, start_min: from * 60, end_min: to * 60, status });
      cursor = to;
    }
    if (cursor < 24) rows.push({ user_id: user.id, weekday: d, start_min: cursor * 60, end_min: 1440, status: "free" });
  }
  await admin("/rest/v1/availability_rules", { method: "POST", body: JSON.stringify(rows) });
}
