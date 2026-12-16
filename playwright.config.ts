import fs from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

function applyEnvFile(fileName: string) {
  const full = path.resolve(__dirname, fileName);
  if (!fs.existsSync(full)) return;
  for (const raw of fs.readFileSync(full, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

applyEnvFile(".env");
if (!process.env.TEST_DATABASE_URL) {
  process.env.TEST_DATABASE_URL =
    "postgresql://massage:massage@localhost:5432/massage_test?schema=public";
}

const port = Number(process.env.E2E_PORT ?? "3001");
// Keep browser origin and Auth.js AUTH_URL on the same host. Mixing
// localhost vs 127.0.0.1 breaks session cookies for local E2E (#216).
const baseURL = process.env.BASE_URL ?? `http://127.0.0.1:${port}`;

/** Production server in CI (#208 AD-4); `next dev` stays the local default. */
const useProdServer = process.env.E2E_SERVER === "start";

// Shared by Playwright helpers and the Next webServer (ISR bust after DB edits).
if (!process.env.E2E_REVALIDATE_SECRET) {
  process.env.E2E_REVALIDATE_SECRET = "e2e-revalidate-local-only";
}

// Isolated E2E database and web server only; never use as a deployment key.
if (!process.env.ADMIN_MFA_ENCRYPTION_KEY) {
  process.env.ADMIN_MFA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
}
if (!process.env.ADMIN_MFA_SETUP_CODE) {
  process.env.ADMIN_MFA_SETUP_CODE = "e2e-only-setup-code-0123456789abcdef";
}

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // With `next start` parallel workers are safe. Keep a modest CI count on
  // free 2-vCPU runners; local Playwright picks a default from CPU count.
  workers: process.env.CI ? 2 : undefined,
  reporter: "list",
  use: {
    baseURL,
    // Fixtures pick slots in the masseur zone, while "My sessions" renders in
    // the browser zone. A UTC browser disagrees about the week around midnight.
    timezoneId: "Europe/Kyiv",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: useProdServer
      ? `npx next start -p ${port}`
      : `npx next dev --webpack -p ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: useProdServer ? 60_000 : 120_000,
    env: {
      ...process.env,
      // Force after spreading process.env so a developer .env AUTH_URL cannot
      // disagree with Playwright baseURL (localhost vs 127.0.0.1).
      AUTH_URL: baseURL,
      // Avoid real provider calls (Resend/etc.) during local Playwright runs.
      EMAIL_PROVIDER: "log",
      // Prefer the dedicated test DB when present so E2E does not touch dev data.
      ...(process.env.TEST_DATABASE_URL
        ? { DATABASE_URL: process.env.TEST_DATABASE_URL }
        : {}),
      // Bust ISR after Prisma-only public-card toggles in E2E (#272).
      E2E_REVALIDATE_SECRET:
        process.env.E2E_REVALIDATE_SECRET ?? "e2e-revalidate-local-only",
    },
  },
});
