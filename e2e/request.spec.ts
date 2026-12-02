import { expect, test } from "@playwright/test";
import { DateTime } from "luxon";
import { clearMailbox, collectErrors, expectNoHorizontalScroll, findMail, seedWeek, setupCouple, snapBoth } from "./helpers";

/*
 * v1.1: dated rolling weeks, the partner's clock, a richer Home, and call
 * requests. Ana (Mexico) asks Ben (Netherlands) for a call; Ben gets an email
 * (Mailpit), accepts on Home, the call is booked for both, and Ana is told.
 */

test.describe.configure({ mode: "serial" });

test("Ana asks Ben for a call by email, Ben accepts, and both have it", async ({ browser }, info) => {
  test.setTimeout(180_000);
  const couple = await setupCouple(browser, "calls", info.project.name, {
    a: { name: "Ana", timeZone: "America/Mexico_City" },
    b: { name: "Ben", timeZone: "Europe/Amsterdam" },
  });
  const ana = couple.a.page;
  const ben = couple.b.page;
  const errors = [collectErrors(ana), collectErrors(ben)];
  await seedWeek(couple.a, [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 8, "sleep"] as [number, number, number, "sleep"]));
  await seedWeek(couple.b, [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 8, "sleep"] as [number, number, number, "sleep"]));
  await clearMailbox(couple.a.email);
  await clearMailbox(couple.b.email);

  // ── Home: names, greeting, dated rolling window, both clocks ──
  await ana.goto("/home");
  await expect(ana.getByRole("heading", { level: 1, name: "Ana & Ben" })).toBeVisible();
  await expect(ana.getByTestId("greeting")).toHaveText(/^(Good (morning|afternoon|evening)|Hello, night owl), Ana$/);
  await expect(ana.getByLabel("At a glance")).toBeVisible();
  const label = ana.getByTestId("window-label").first();
  const todayMx = DateTime.now().setZone("America/Mexico_City");
  await expect(label).toContainText(todayMx.toFormat("yyyy"));
  await expect(label).toContainText(todayMx.toFormat("ccc d"));
  const heatmap = ana.getByRole("grid", { name: /Your next two weeks/ });
  await expect(heatmap.getByRole("rowheader").first()).toHaveAttribute("aria-label", `${todayMx.toFormat("cccc d LLLL")}, today`);
  // On Ben's clock the 7 days start on his today.
  await ana.getByRole("button", { name: /Ben’s clock/ }).click();
  const todayNl = DateTime.now().setZone("Europe/Amsterdam");
  await expect(ana.getByRole("grid", { name: /on the clock in the Netherlands/ }).getByRole("rowheader").first()).toHaveAttribute(
    "aria-label",
    new RegExp(`^${todayNl.toFormat("cccc d LLLL")}`),
  );
  await ana.getByRole("button", { name: /My clock/ }).click();
  await expectNoHorizontalScroll(ana);
  await snapBoth(ana, "home-v11");

  // ── Ana asks from "Next shared time" ──
  const shared = ana.getByRole("list", { name: "Shared free time" });
  await shared.getByRole("button", { name: "Ask Ben" }).nth(1).click();
  const sheet = ana.getByRole("dialog", { name: "Ask Ben for a call" });
  await expect(sheet).toBeVisible();
  await sheet.getByLabel("Message (optional)").fill("Movie night?");
  await sheet.getByRole("button", { name: "Check" }).click();
  await expect(sheet.getByTestId("call-preview")).toContainText("Would email Ben asking for a call on");
  await snapBoth(ana, "ask-call");
  await sheet.getByRole("button", { name: "Send request" }).click();
  await expect(ana.getByText(/We emailed Ben\./)).toBeVisible();
  await expect(ana.getByTestId("request")).toContainText("You asked Ben");
  await expect(ana.getByTestId("request")).toContainText("Waiting");

  // ── Ben's email ──
  const mail = await findMail(couple.b.email, "Ana would like a call");
  expect(mail.Text).toContain("in the Netherlands (your time)");
  expect(mail.Text).toContain("in Mexico (Ana’s time)");
  expect(mail.Text).toContain("“Movie night?”");
  expect(mail.Text).toMatch(/\/home#requests/);

  // ── Ben accepts on Home ──
  await ben.goto("/home");
  await expect(ben.getByRole("link", { name: /Home.*1 call request waiting/ })).toBeVisible();
  const request = ben.getByTestId("request");
  await expect(request).toContainText("Ana asked for a call");
  await expect(request).toContainText("“Movie night?”");
  await request.getByRole("button", { name: "Accept" }).click();
  await expect(ben.getByTestId("request-preview")).toContainText("Would accept Ana’s request and book a call on");
  await ben.getByRole("button", { name: "Accept and book" }).click();
  await expect(ben.getByText(/^Booked a call on .*We let Ana know\.$/)).toBeVisible();
  await expectNoHorizontalScroll(ben);

  // ── Both have the call; Ana is told ──
  await ben.goto("/calls");
  await expect(ben.getByTestId("call")).toHaveCount(1);
  await ana.goto("/calls");
  await expect(ana.getByTestId("call")).toHaveCount(1);
  await expect(ana.getByTestId("request")).toContainText("Booked");
  await findMail(couple.a.email, "Ben said yes");

  expect(errors[0], "no console errors for Ana").toEqual([]);
  expect(errors[1], "no console errors for Ben").toEqual([]);
  await couple.close();
});
