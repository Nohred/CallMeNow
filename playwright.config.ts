import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // Two-person specs open two browsers each against one local server: cap the parallelism.
  workers: process.env.CI ? 2 : 4,
  // Server actions on a busy local machine can take a few seconds.
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      // Mobile first: the reference width is 390 px (iPhone 12–15).
      name: "mobile-390",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "desktop-1280",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } },
      // The pairing flow uses the two allowlisted test accounts, so it runs once (in mobile-390).
      testIgnore: /pairing\.spec\.ts/,
    },
  ],
  webServer: {
    // Production build: the same headers and CSP that Vercel will serve.
    command: `pnpm build && pnpm start --hostname 127.0.0.1 --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    // Serves /design-preview (sample heatmap weeks) in the test build.
    // Call-request emails go to the local Mailpit.
    env: { CALLMENOW_DESIGN_PREVIEW: "1", MAILPIT_URL: "http://127.0.0.1:54324" },
  },
});
