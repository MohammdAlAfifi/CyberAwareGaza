import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "../e2e",
  testMatch: [
    "foundation.spec.ts",
    "assessment-feedback.spec.ts",
    "admin-feedback.spec.ts",
  ],
  outputDir: "../tmp/security-browser",
  workers: 1,
  retries: 0,
  reporter: [
    ["json", { outputFile: "evidence/browser-results.json" }],
  ],
  use: {
    baseURL: "http://127.0.0.1:3407",
    trace: "off",
    screenshot: "off",
    video: "off",
    ...devices["Desktop Chrome"],
  },
});
