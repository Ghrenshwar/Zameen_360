import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 50000,
  expect: { timeout: 7000 },
  reporter: "list",
  use: {
    actionTimeout: 8000,
    baseURL: "http://127.0.0.1:5197",
    channel: process.platform === "win32" ? "chrome" : undefined,
    screenshot: "only-on-failure",
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: "npm run start",
    url: "http://127.0.0.1:5197/api/health",
    env: { TEST_DB: "memory", PORT: "5197" },
    reuseExistingServer: false,
    timeout: 80000,
  },
});
