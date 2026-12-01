import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "../../tmp/remediation-20261109b/e2e",
  tsconfig: "../../tsconfig.json",
  outputDir: "../../tmp/remediation-20261109b/browser-artifacts",
  workers: 1,
  retries: 0,
  forbidOnly: true,
  expect: { timeout: 15_000 },
  reporter: [["json", { outputFile: "security-remediation/20261109/playwright-results.json" }]],
  use: { baseURL: "http://127.0.0.1:3419", trace: "off", screenshot: "off", ...devices["Desktop Chrome"] },
});
