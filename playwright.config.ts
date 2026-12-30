import { defineConfig, devices } from "@playwright/test";

const port = 3100;

/** Runs against a production build and the test database. Start with: npm run build && npm run test:e2e */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/integration/global-setup.ts",
  timeout: 60_000,
  workers: process.env.CI ? 2 : 4,
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure", ...(process.env.CHROME_PATH ? { launchOptions: { executablePath: process.env.CHROME_PATH } } : {}) },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 }, hasTouch: true }, testMatch: /layout/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /layout/ },
  ],
  webServer: {
    command: `npx next start -p ${port}`, url: `http://localhost:${port}/api/health`, reuseExistingServer: false, timeout: 60_000,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://cyberlab:cyberlab_local@127.0.0.1:5433/cyberlab_test",
      BETTER_AUTH_SECRET: "end-to-end-tests-only-secret-0123456789", BETTER_AUTH_URL: `http://localhost:${port}`,
    },
  },
});
