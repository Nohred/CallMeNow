import { expect, test, type Page } from "@playwright/test";
import { collectErrors, expectNoHorizontalScroll } from "./helpers";

/*
 * The redesigned heatmap, on the design preview page (sample weeks from the
 * real domain layer). Runs at 390 px and 1280 px.
 */

const winter = (page: Page) => page.getByTestId("preview-winter");
const cell = (page: Page, section: string, day: number, hour: number) =>
  page.getByTestId(section).locator(`[data-cell="${day}-${hour}"]`);

test.beforeEach(async ({ page }) => {
  await page.goto("/design-preview");
  await expect(page.getByRole("heading", { name: "Design preview" })).toBeVisible();
});

test("the heatmap renders 7 × 24 hours with a legend and no page overflow", async ({ page }) => {
  const errors = collectErrors(page);
  await page.reload();
  const grid = winter(page).getByRole("grid");
  await expect(grid.getByRole("row")).toHaveCount(8);
  await expect(grid.getByRole("gridcell")).toHaveCount(7 * 24);
  await expect(winter(page).getByRole("list", { name: "Legend" })).toContainText("Both free");
  await expect(winter(page).getByRole("list", { name: "Legend" })).toContainText("Booked call");
  await expect(winter(page).getByRole("list", { name: "Who is who" })).toContainText("You in Mexico");
  await expect(winter(page).getByRole("list", { name: "Who is who" })).toContainText("Ben in the Netherlands");
  // Monday 07:00 in Mexico is 14:00 in the Netherlands: both free for two hours.
  await expect(cell(page, "preview-winter", 0, 7)).toHaveAttribute("data-state", "best");
  await expect(cell(page, "preview-winter", 1, 7)).toHaveAttribute("data-state", "booked");
  await expectNoHorizontalScroll(page);
  expect(errors).toEqual([]);
});

test("tapping an hour shows it on both clocks; Esc closes it", async ({ page }) => {
  await cell(page, "preview-winter", 1, 8).click();
  const tip = winter(page).getByRole("tooltip");
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("Both free");
  await expect(tip).toContainText(/Tue \d+ \w+, 08:00–09:00/);
  await expect(tip).toContainText(/Tue \d+ \w+, 15:00–16:00/);
  await expect(tip).toContainText("Ben in the Netherlands");
  await expect(tip).toBeInViewport();
  await page.screenshot({ path: `e2e/screenshots/preview-tooltip-${page.viewportSize()!.width}.png` });
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
});

test("arrow keys move between hours", async ({ page }) => {
  await cell(page, "preview-winter", 0, 7).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowRight");
  await expect(cell(page, "preview-winter", 0, 8)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(cell(page, "preview-winter", 1, 8)).toBeFocused();
  await expect(cell(page, "preview-winter", 1, 8)).toHaveAttribute("tabindex", "0");
  await expect(cell(page, "preview-winter", 0, 7)).toHaveAttribute("tabindex", "-1");
});

test("day labels stay put while the hours scroll sideways", async ({ page }) => {
  const scroller = winter(page).getByRole("grid").locator("..");
  const label = winter(page).getByRole("rowheader").first();
  await label.scrollIntoViewIfNeeded();
  const before = (await label.boundingBox())!.x;
  await scroller.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await page.waitForTimeout(100);
  expect(Math.abs((await label.boundingBox())!.x - before)).toBeLessThan(1);
  await expect(label).toBeInViewport();
});

test("the switch draws the week on the partner's clock", async ({ page }) => {
  await winter(page).getByRole("button", { name: "Ben’s clock" }).click();
  await expect(winter(page).getByRole("button", { name: "Ben’s clock" })).toHaveAttribute("aria-pressed", "true");
  // Monday 14:00 in the Netherlands is Monday 07:00 in Mexico.
  await expect(cell(page, "preview-winter", 0, 14)).toHaveAttribute("data-state", "best");
});

test("Amsterdam DST: the spring-forward hour is skipped and the fall-back hour is marked", async ({ page }) => {
  await expect(cell(page, "preview-spring", 6, 2)).toHaveAttribute("data-state", "skipped");
  await expect(cell(page, "preview-spring", 6, 2)).toHaveAttribute("aria-label", /clocks go forward/);
  await expect(cell(page, "preview-autumn", 6, 2)).toHaveAttribute("aria-label", /happens twice/);
  await expect(page.getByTestId("preview-spring")).toContainText("The clocks change this week");
});

test("decorations are hidden from assistive tech and never cover the grid", async ({ page }) => {
  expect(await page.locator("svg:not([aria-hidden='true'])").count()).toBe(0);
  expect(await page.locator("header > [aria-hidden='true'], footer > [aria-hidden='true']").count()).toBeGreaterThanOrEqual(3);
  for (const scene of await page.locator("header > [aria-hidden='true'], footer > [aria-hidden='true']").all()) {
    await expect(scene).toHaveCSS("pointer-events", "none");
  }
  // The center of an hour cell is the cell itself, not a decoration on top of it.
  const target = cell(page, "preview-winter", 2, 12);
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  const hit = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest("[data-cell]")?.getAttribute("data-cell"),
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  expect(hit).toBe("2-12");
});

test("screenshots for review", async ({ page }) => {
  const width = page.viewportSize()!.width;
  await page.waitForTimeout(800);
  await page.screenshot({ path: `e2e/screenshots/preview-${width}.png`, fullPage: true, animations: "disabled" });
  await page.goto("/");
  await page.screenshot({ path: `e2e/screenshots/landing-${width}.png`, fullPage: true, animations: "disabled" });
  await page.goto("/sign-in");
  await page.screenshot({ path: `e2e/screenshots/sign-in-${width}.png`, fullPage: true, animations: "disabled" });
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("nothing animates", async ({ page }) => {
    await page.reload();
    await page.waitForTimeout(500);
    const running = await page.evaluate(() => document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? "transition"));
    expect(running).toEqual([]);
  });
});
