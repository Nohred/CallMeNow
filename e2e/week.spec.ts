import { expect, test, type Locator, type Page } from "@playwright/test";
import { collectErrors, expectNoHorizontalScroll, setupCouple, snapBoth } from "./helpers";

/*
 * Milestone A and B: paint the typical week (tap, drag, eraser, shortcuts),
 * preview and save, the unsaved-changes guard, the partner's week on the
 * viewer's clock, and a date exception.
 */

test.describe.configure({ mode: "serial" });

const cell = (page: Page, day: string, hour: number) =>
  page.getByRole("grid", { name: /typical week/ }).getByRole("gridcell", {
    name: new RegExp(`^${day} ${String(hour).padStart(2, "0")}:00 to`),
  });

async function drag(page: Page, from: Locator, to: Locator) {
  // Start near the top of the screen, below the sticky day labels.
  await from.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 110));
  const a = (await from.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  const b = (await to.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

test("paint, preview, save; the partner sees it on their clock; exceptions", async ({ browser }, info) => {
  test.setTimeout(120_000);
  const couple = await setupCouple(browser, "week", info.project.name, {
    a: { name: "Ana", timeZone: "America/Mexico_City" },
    b: { name: "Ben", timeZone: "Europe/Amsterdam" },
  });
  const { a, b } = couple;
  const errors = collectErrors(a.page);
  const ana = a.page;

  await ana.goto("/week");
  await expect(ana.getByRole("heading", { name: "My week", level: 1 })).toBeVisible();
  await expect(ana.getByTestId("unsaved")).toHaveText("Not saved yet");
  await expect(cell(ana, "Monday", 9)).toHaveAttribute("data-status", "free");

  // Drag a rectangle: Monday–Friday 09:00–17:59 → busy.
  await drag(ana, cell(ana, "Monday", 9), cell(ana, "Friday", 17));
  await expect(cell(ana, "Wednesday", 12)).toHaveAttribute("data-status", "busy");
  await expect(cell(ana, "Saturday", 12)).toHaveAttribute("data-status", "free");
  await expect(ana.getByTestId("unsaved")).toHaveText("45 unsaved hours");

  // Asleep tool, tap; then the eraser.
  await ana.getByText("Asleep", { exact: true }).click();
  await cell(ana, "Sunday", 23).click();
  await expect(cell(ana, "Sunday", 23)).toHaveAttribute("data-status", "sleep");
  await ana.getByText("Eraser", { exact: true }).click();
  await cell(ana, "Friday", 17).click();
  await expect(cell(ana, "Friday", 17)).toHaveAttribute("data-status", "free");

  // Shortcuts: copy Monday to the weekdays, clear Sunday.
  await ana.getByRole("button", { name: "Copy Monday to weekdays" }).click();
  await expect(cell(ana, "Friday", 17)).toHaveAttribute("data-status", "busy");
  await ana.getByLabel("Clear a day").selectOption("sunday");
  await expect(cell(ana, "Sunday", 23)).toHaveAttribute("data-status", "free");
  await expectNoHorizontalScroll(ana);

  // Keyboard: Space paints the focused cell with the current tool (busy).
  await ana.getByText("Busy", { exact: true }).click();
  await cell(ana, "Saturday", 10).focus();
  await ana.keyboard.press("Space");
  await expect(cell(ana, "Saturday", 10)).toHaveAttribute("data-status", "busy");
  await ana.keyboard.press("Space");
  await expect(cell(ana, "Saturday", 10)).toHaveAttribute("data-status", "free");

  // Leaving with unsaved changes asks first.
  ana.once("dialog", (d) => d.dismiss());
  await ana.getByRole("link", { name: "Home" }).click();
  await expect(ana).toHaveURL(/\/week$/);

  // Preview (dry run), then save.
  await ana.getByRole("button", { name: "Save week" }).click();
  await expect(ana.getByTestId("week-preview")).toHaveText(
    "Would save your typical week. Every day: Mon–Fri 09:00–18:00 busy; Sat, Sun all free.",
  );
  await snapBoth(ana, "week-preview");
  await ana.getByRole("button", { name: "Save", exact: true }).click();
  await expect(ana.getByText("Saved your typical week.", { exact: false })).toBeVisible();
  await expect(ana.getByTestId("unsaved")).toHaveText("All saved");

  await ana.reload();
  await expect(cell(ana, "Thursday", 9)).toHaveAttribute("data-status", "busy");
  await expect(cell(ana, "Thursday", 8)).toHaveAttribute("data-status", "free");
  await snapBoth(ana, "week");

  // Ben sees Ana's week on his clock (Amsterdam is 7 h ahead in winter, 8 h in summer).
  await b.page.goto("/week");
  const partner = b.page.getByRole("table", { name: "Ana’s week on your clock" });
  await expect(partner).toBeVisible();
  const busyHours = await partner.locator('[data-status="busy"]').count();
  expect(busyHours).toBeGreaterThanOrEqual(5 * 9 - 9); // all of Mon–Fri 09–18 that falls in this week
  await expect(partner.getByRole("cell", { name: /^Monday \d+ \w+ 1[67]:00: busy/ }).first()).toBeVisible();
  await expect(partner.getByRole("cell", { name: /^Monday \d+ \w+ 08:00: free/ })).toBeVisible();
  await expectNoHorizontalScroll(b.page);

  // An exception: tomorrow, all busy except nothing else; then back to normal.
  const tomorrow = await ana.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  await ana.getByLabel("Date").fill(tomorrow);
  const day = ana.getByRole("grid", { name: /on your clock/ }).last();
  await drag(
    ana,
    day.getByRole("gridcell", { name: /08:00 to/ }),
    day.getByRole("gridcell", { name: /19:00 to/ }),
  );
  await ana.getByLabel("Note (optional)").fill("Exam");
  await ana.getByRole("button", { name: "Save exception" }).click();
  await expect(ana.getByTestId("exception-preview")).toContainText("(Exam): 08:00–20:00 busy.");
  await ana.getByRole("button", { name: "Save", exact: true }).click();
  const list = ana.getByRole("list", { name: "Upcoming exceptions" });
  await expect(list).toContainText("Exam");
  await expect(list).toContainText("08:00–20:00 busy");

  await list.getByRole("button", { name: "Back to normal" }).click();
  await expect(ana.getByTestId("exception-preview")).toContainText("Would remove the exception on");
  await ana.getByRole("button", { name: "Back to normal" }).last().click();
  await expect(list).toHaveCount(0);

  expect(errors).toEqual([]);
  await couple.close();
});
