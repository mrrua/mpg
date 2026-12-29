import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const data = (process.env.E2E_DATA ??= path.join(os.tmpdir(), `mpg-e2e-${Date.now()}`));

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 2, // one per size, each with its own account
  use: { baseURL: "http://localhost:3100", channel: "chrome", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
  webServer: {
    command: "node scripts/migrate.mjs && npx next dev -p 3100",
    url: "http://localhost:3100/api/health",
    env: { CARAVELA_DATA: data, MAIL_FILE: path.join(data, "mail.jsonl"), BETTER_AUTH_URL: "http://localhost:3100", SMTP_HOST: "" },
  },
});
