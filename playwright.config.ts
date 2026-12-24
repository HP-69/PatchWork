import { defineConfig } from "@playwright/test";

const PORT = 3100;

/** Runs against the production build, because offline page loading only exists there. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // On GitHub, show each failure on the run's summary page.
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  webServer: [
    { command: `npm run start -w @patchwork/web -- -p ${PORT}`, port: PORT },
    { command: "npm run start -w @patchwork/server", url: "http://localhost:4000/healthz" },
  ],
});
