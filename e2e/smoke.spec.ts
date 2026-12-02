import { expect, test } from "@playwright/test";

test("home page renders in English at 390 px with security headers", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  page.on("pageerror", (err) => errors.push(err.message));

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);

  await expect(page).toHaveTitle("CallMeNow");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find the hours you’re both free.");
  await expect(page.getByText("Being built now")).toBeVisible();
  // The illustration is computed by the domain layer: winter offset MX → NL is +7 h.
  await expect(page.locator("figcaption")).toContainText("07:00–16:00");
  await expect(page.locator("figcaption")).toContainText("14:00–23:00");

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "no horizontal scroll at 390 px").toBe(0);

  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();

  expect(errors, "no console errors (including CSP violations)").toEqual([]);
});

test("keep-alive cron rejects requests without the secret", async ({ request }) => {
  const anonymous = await request.get("/api/cron/keepalive");
  expect(anonymous.status()).toBe(401);

  const wrong = await request.get("/api/cron/keepalive", {
    headers: { Authorization: "Bearer not-the-secret" },
  });
  expect(wrong.status()).toBe(401);
});
