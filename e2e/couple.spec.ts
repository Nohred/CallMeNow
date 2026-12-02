import { expect, test, type Page } from "@playwright/test";
import { validateIcs } from "../src/domain/calls/ics";
import { collectErrors, expectNoHorizontalScroll, setupCouple, snapBoth } from "./helpers";

/*
 * The v1 story with two people: both paint their weeks in the app, the
 * overlap appears on Home, Ana books a weekly call from "Next shared time",
 * both see it (Home heatmap and Calls), the .ics file is valid, and the
 * calendar subscription feed serves it.
 */

test.describe.configure({ mode: "serial" });

const grid = (page: Page) => page.getByRole("grid", { name: /typical week/ });
const cell = (page: Page, day: string, hour: number) =>
  grid(page).getByRole("gridcell", { name: new RegExp(`^${day} ${String(hour).padStart(2, "0")}:00 to`) });

/** Paints `status` on every day for hours [from, to) using drags, then saves. */
async function paintWeek(page: Page, rows: Array<{ status: "Busy" | "Asleep"; from: number; to: number }>) {
  await page.goto("/week");
  for (const row of rows) {
    await page.getByText(row.status, { exact: true }).click();
    for (let h = row.from; h < row.to; h++) {
      // A tap per hour on Monday, then "Copy Monday to weekdays" and the weekend by hand.
      await cell(page, "Monday", h).click();
      await cell(page, "Saturday", h).click();
      await cell(page, "Sunday", h).click();
    }
  }
  await page.getByRole("button", { name: "Copy Monday to weekdays" }).click();
  await page.getByRole("button", { name: "Save week" }).click();
  await expect(page.getByTestId("week-preview")).toContainText("Would save your typical week.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("unsaved")).toHaveText("All saved");
}

test("two people paint, see the overlap, book a call, and both get it in their calendars", async ({ browser }, info) => {
  test.setTimeout(180_000);
  const couple = await setupCouple(browser, "couple", info.project.name, {
    a: { name: "Ana", timeZone: "America/Mexico_City" },
    b: { name: "Ben", timeZone: "Europe/Amsterdam" },
  });
  const ana = couple.a.page;
  const ben = couple.b.page;
  const anaErrors = collectErrors(ana);
  const benErrors = collectErrors(ben);

  // Before anyone paints: the empty state points to My week.
  await ana.goto("/home");
  await expect(ana.getByRole("heading", { name: "Your week is still a blank page" })).toBeVisible();

  // Ana (Mexico City) sleeps 00–07 and works 07–12; Ben (Amsterdam) sleeps 00–08 and works 08–17.
  // Shared free time: Ana 12:00–24:00 ∩ Ben 17:00–24:00 → Ben 17:00–24:00 = Ana 10:00–17:00 (winter) → 12:00–17:00 Ana.
  await paintWeek(ana, [
    { status: "Asleep", from: 0, to: 7 },
    { status: "Busy", from: 7, to: 12 },
  ]);
  await ben.goto("/home");
  await expect(ben.getByRole("heading", { name: "Waiting for Ana’s week" })).toHaveCount(0);
  await expect(ben.getByRole("heading", { name: "Your week is still a blank page" })).toBeVisible();
  await paintWeek(ben, [
    { status: "Asleep", from: 0, to: 8 },
    { status: "Busy", from: 8, to: 17 },
  ]);

  // ── Home: the overlap appears for both ──
  await ana.goto("/home");
  const heatmap = ana.getByRole("grid", { name: /Your next two weeks/ });
  await expect(heatmap).toBeVisible();
  expect(await heatmap.locator('[data-state="both"], [data-state="best"]').count()).toBeGreaterThan(10);
  const shared = ana.getByRole("list", { name: "Shared free time" });
  await expect(shared.getByRole("listitem").first()).toBeVisible();
  await expect(shared.getByRole("listitem").first()).toContainText("in the Netherlands");
  await expectNoHorizontalScroll(ana);
  await snapBoth(ana, "home");

  // ── Ana books a weekly call from "Next shared time": preview (dry run), then book ──
  await shared.getByRole("button", { name: "Book" }).nth(1).click();
  const sheet = ana.getByRole("dialog", { name: "Book a call" });
  await expect(sheet).toBeVisible();
  await sheet.getByLabel("Start (your time)").fill("13:00");
  await expect(sheet.getByTestId("partner-time")).toContainText("20:00 for Ben in the Netherlands");
  await sheet.getByText("Every week").click();
  await sheet.getByRole("button", { name: "Check" }).click();
  await expect(sheet.getByTestId("call-preview")).toContainText("Would book a weekly call on");
  await expect(sheet.getByTestId("call-preview")).toContainText("at 13:00 your time (20:00 for Ben)");
  await expect(sheet.getByTestId("call-preview")).not.toContainText("Heads-up");
  await snapBoth(ana, "book-call");
  await sheet.getByRole("button", { name: "Book call" }).click();
  await expect(sheet).toBeHidden();
  await expect(ana.getByText(/^Booked a weekly call on/)).toBeVisible();
  await expect(heatmap.locator('[data-state="booked"]').first()).toBeVisible();

  // ── Booking outside shared time warns but is allowed ──
  await ana.goto("/calls");
  await ana.getByRole("button", { name: "Book a call" }).click();
  const sheet2 = ana.getByRole("dialog", { name: "Book a call" });
  await sheet2.getByLabel("Start (your time)").fill("08:00");
  const tomorrow = await ana.evaluate(() => {
    const d = new Date(Date.now() + 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  await sheet2.getByLabel("Date").fill(tomorrow);
  await sheet2.getByRole("button", { name: "Check" }).click();
  await expect(sheet2.getByTestId("call-preview")).toContainText("Heads-up: that’s outside the time you’re both free.");
  await sheet2.getByRole("button", { name: "Book call" }).click();
  await expect(ana.getByTestId("call")).toHaveCount(2);

  // ── Ana cancels the one-time call (dry run first) ──
  const oneTime = ana.getByTestId("call").filter({ hasText: "One time" });
  await oneTime.getByRole("button", { name: "Cancel call" }).click();
  await expect(ana.getByTestId("cancel-preview")).toContainText("Would cancel a call on");
  await ana.getByRole("dialog", { name: "Cancel this call?" }).getByRole("button", { name: "Cancel call" }).click();
  await expect(ana.getByTestId("call")).toHaveCount(1);
  await expectNoHorizontalScroll(ana);
  await snapBoth(ana, "calls");

  // ── Ben sees the call on Home and in Calls, on his clock ──
  await ben.goto("/home");
  await expect(ben.getByRole("grid", { name: /Your next two weeks/ }).locator('[data-state="booked"]').first()).toBeVisible();
  await ben.goto("/calls");
  const benCall = ben.getByTestId("call");
  await expect(benCall).toHaveCount(1);
  await expect(benCall).toContainText(/20:00 your time|21:00 your time/);
  await expect(benCall).toContainText("booked by Ana");

  // ── The .ics download is valid ──
  const [download] = await Promise.all([ben.waitForEvent("download"), benCall.getByRole("link", { name: "Add to calendar" }).click()]);
  const ics = await (await download.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString("utf8"));
  expect(validateIcs(ics)).toEqual([]);
  expect(ics).toContain("RRULE:FREQ=WEEKLY");
  expect(ics).toContain("DTSTART;TZID=America/Mexico_City:");
  expect(ics).toMatch(/T130000\r\n/);
  expect(ics).toContain("TRIGGER:-PT15M");
  expect(ics).toContain("SUMMARY:Call with Ana");

  // ── Calendar subscription: create the link, the feed serves the call; a new link revokes it ──
  await ben.goto("/settings");
  await ben.getByRole("button", { name: "Create a subscription link" }).click();
  await expect(ben.getByRole("dialog", { name: "Create a link?" })).toContainText("Would create a new calendar link.");
  await ben.getByRole("button", { name: "Create link" }).click();
  const link = await ben.getByLabel("Calendar link").inputValue();
  expect(link).toMatch(/\/api\/calendar\/[0-9a-f]{64}\.ics$/);
  const feed = await ben.request.get(link);
  expect(feed.headers()["content-type"]).toContain("text/calendar");
  const feedText = await feed.text();
  expect(validateIcs(feedText)).toEqual([]);
  expect(feedText).toContain("X-WR-CALNAME:CallMeNow");
  expect(feedText.match(/BEGIN:VEVENT/g)).toHaveLength(2); // the weekly call + Ana's cancelled one
  expect(feedText).toContain("STATUS:CANCELLED");
  await expectNoHorizontalScroll(ben);

  await ben.reload();
  await ben.getByRole("button", { name: "Make a new link" }).click();
  await ben.getByRole("dialog", { name: "Make a new link?" }).getByRole("button", { name: "Make a new link" }).click();
  await expect(ben.getByLabel("Calendar link")).not.toHaveValue(link);
  expect(await (await ben.request.get(link)).text()).not.toContain("BEGIN:VEVENT");

  expect(anaErrors).toEqual([]);
  expect(benErrors).toEqual([]);
  await couple.close();
});
