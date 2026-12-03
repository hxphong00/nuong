const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://127.0.0.1:18077",
    channel: process.env.CHROME_CHANNEL || undefined,
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "node scripts/serve-e2e.mjs",
        url: "http://127.0.0.1:18077/staff",
        reuseExistingServer: false,
      },
});
