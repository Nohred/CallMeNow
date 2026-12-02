import { expect, test } from "@playwright/test";

/*
 * Milestone E: installable app. Manifest, icons, iOS meta tags, the service
 * worker registers under the CSP, and the offline page is served from cache.
 */

test("manifest, icons and iOS meta tags are served", async ({ page, request }) => {
  await page.goto("/sign-in");
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(manifestHref).toBeTruthy();
  const manifest = await (await request.get(manifestHref!)).json();
  expect(manifest).toMatchObject({ name: "CallMeNow", display: "standalone", start_url: "/home" });
  for (const icon of manifest.icons as Array<{ src: string; sizes: string }>) {
    const res = await request.get(icon.src);
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect((await request.get(apple!)).headers()["content-type"]).toBe("image/png");
  await expect(page.locator('meta[name="mobile-web-app-capable"], meta[name="apple-mobile-web-app-capable"]').first()).toHaveAttribute(
    "content",
    "yes",
  );
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "CallMeNow");
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
});

test("the service worker registers without CSP errors and serves the offline page", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  await page.goto("/sign-in");
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/\/$/);
  const sw = await page.request.get("/sw.js");
  expect(sw.headers()["cache-control"]).toContain("no-cache");

  // Wait until the shell is cached, then go offline.
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match("/offline")))).toBe(true);
  await context.setOffline(true);
  await page.goto("/sign-in").catch(() => undefined);
  await expect(page.getByRole("heading", { name: "You’re offline" })).toBeVisible();
  await context.setOffline(false);
  expect(errors.filter((e) => /Content Security Policy|Refused/.test(e))).toEqual([]);
});
