import { defineConfig, devices } from "@playwright/test";
import { STORAGE_STATE } from "./fixtures/seed-users";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

/**
 * Shared by every browser project: the session written by the setup project,
 * and the viewport the other two suites use.
 *
 * `storageState` belongs HERE, in project config — not in a `test.use()` call
 * inside an imported helper module, where Playwright silently ignores it. See
 * the comment in fixtures/test.ts for the failure that taught us.
 */
const AUTHENTICATED = {
  storageState: STORAGE_STATE,
  viewport: { width: 1280, height: 1000 },
};

/**
 * Playwright configuration for cypress-realworld-app.
 *
 * Two decisions here shape the whole suite:
 *
 * 1. `testIdAttribute: "data-test"` rewires `page.getByTestId()` onto the
 *    attribute this application actually uses (Playwright defaults to
 *    `data-testid`). Every page object can then read as `getByTestId("sidenav")`
 *    instead of carrying raw CSS strings.
 *
 * 2. A `setup` project logs in once and writes the session to disk; the test
 *    projects declare `dependencies: ["setup"]` and reuse it. Authentication is
 *    paid for once per run, not once per test.
 */
export default defineConfig({
  testDir: ".",
  outputDir: "test-results",

  // Real parallelism: Playwright runs each file in its own worker process.
  // Halved on CI because shared runners have fewer cores than a dev laptop.
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,

  // Fail the run if someone leaves a `test.only` in a committed file.
  forbidOnly: !!process.env.CI,
  // No retries: the app runs locally from a pinned commit with fixed seed data,
  // so a retry would only hide a real failure or a test bug. Cypress and
  // Selenium do the same.
  retries: 0,

  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }], ["junit", { outputFile: "test-results/junit.xml" }]]
    : [["list"], ["html", { open: "never" }]],

  use: {
    baseURL: BASE_URL,
    // A full DOM/network/console timeline of every failed test, uploaded by CI.
    // With no retries, "on-first-retry" would never record anything.
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    testIdAttribute: "data-test",
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
  },

  expect: {
    // Web-first assertions retry until this deadline, which is what removes the
    // need for explicit sleeps anywhere in the suite.
    timeout: 8_000,
  },

  projects: [
    {
      name: "setup",
      testMatch: /fixtures\/auth\.setup\.ts/,
    },
    {
      name: "chromium",
      testMatch: /tests\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], ...AUTHENTICATED },
      dependencies: ["setup"],
    },
    {
      name: "firefox",
      testMatch: /tests\/.*\.spec\.ts/,
      use: { ...devices["Desktop Firefox"], ...AUTHENTICATED },
      dependencies: ["setup"],
    },
    {
      name: "webkit",
      testMatch: /tests\/.*\.spec\.ts/,
      use: { ...devices["Desktop Safari"], ...AUTHENTICATED },
      dependencies: ["setup"],
    },
    {
      name: "mobile-chrome",
      testMatch: /tests\/.*\.spec\.ts/,
      // Keeps the device's own viewport, so the drawer really does collapse
      // behind the hamburger and the page objects get exercised in that mode.
      use: { ...devices["Pixel 7"], storageState: STORAGE_STATE },
      dependencies: ["setup"],
    },
  ],

  /**
   * Optional: let Playwright start the application itself.
   *
   * Enabled by setting RWA_PATH to a checkout of cypress-realworld-app. Without
   * it the suite assumes the app is already running, which is the usual local
   * workflow (`yarn dev` in one terminal, tests in another).
   */
  ...(process.env.RWA_PATH
    ? {
        webServer: {
          command: "yarn dev",
          cwd: process.env.RWA_PATH,
          url: BASE_URL,
          reuseExistingServer: !process.env.CI,
          timeout: 180_000,
        },
      }
    : {}),
});
