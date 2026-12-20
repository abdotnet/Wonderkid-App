import { defineConfig } from "@playwright/test";

// Set PORT if the dev server is already using 1420.
const url = `http://localhost:${process.env.PORT ?? 1420}`;

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 2,
  use: { baseURL: url, channel: "msedge" },
  webServer: {
    command: "npm run build && node e2e/serve.mjs",
    url,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
