import { defineConfig, devices } from "@playwright/test";
import { STUDENT } from "./e2e/session";

/** End-to-end tests: the built site against the API with a stub model.
 * The API needs a migrated database in DATABASE_URL, and both need the
 * local Supabase stack. The setup project signs in once; the other specs
 * reuse its session. */
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:3000" },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], storageState: STUDENT },
      dependencies: ["setup"],
    },
    {
      name: "phone",
      use: { ...devices["Pixel 7"], storageState: STUDENT },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      command: "uv run python tests/stub_server.py",
      cwd: "../api",
      env: { SUPABASE_URL: "http://127.0.0.1:54321" },
      url: "http://localhost:8000/health",
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm run build && npm run start",
      url: "http://localhost:3000",
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
