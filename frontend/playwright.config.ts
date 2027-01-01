import { defineConfig } from "@playwright/test";

const baseURL = process.env.FRAUDX_E2E_URL;
if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL) || !process.env.FRAUDX_E2E_RUN) {
  throw new Error("Use python -m scripts.check_stack to run against a disposable stack.");
}

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.pw.ts",
  forbidOnly: true,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    channel: process.env.FRAUDX_BROWSER_CHANNEL,
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 960 },
  },
});
