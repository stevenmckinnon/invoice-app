import { defineConfig, devices } from "@playwright/test";

import { E2E_BASE_URL, E2E_PORT, STORAGE_STATE, e2eEnv } from "./e2e/env";

const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.results",
  // The tests share one seeded user, so they run one at a time
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI
    ? [["github"], ["html", { outputFolder: "e2e/.report", open: "never" }]]
    : [["list"], ["html", { outputFolder: "e2e/.report", open: "never" }]],
  use: {
    baseURL: E2E_BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: STORAGE_STATE },
      dependencies: ["setup"],
    },
  ],
  // A production build on a port of its own, so it runs beside `pnpm dev`.
  // The database is rebuilt first; see e2e/prepare-db.ts.
  webServer: {
    command: `pnpm e2e:db && pnpm build && pnpm start --port ${E2E_PORT}`,
    url: E2E_BASE_URL,
    env: e2eEnv,
    timeout: 300_000,
    // Never reuse: a server left running could be on old code or old data
    reuseExistingServer: false,
    // The build log is only worth reading when CI fails
    stdout: CI ? "pipe" : "ignore",
    stderr: "pipe",
  },
});
