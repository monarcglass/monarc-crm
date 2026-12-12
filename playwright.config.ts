import { defineConfig, devices } from "@playwright/test";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    env: {
      DATABASE_URL,
      SESSION_SECRET: "test-session-secret-at-least-32-characters-long",
      INSECURE_COOKIES: "1",
      FILE_STORAGE_DIR: "storage-test",
      // MYOB is played by a stand-in server the accounting tests start on this port.
      MYOB_CLIENT_ID: "test-client-id",
      MYOB_CLIENT_SECRET: "test-client-secret",
      MYOB_API_BASE: "http://127.0.0.1:3199/accountright",
      MYOB_AUTH_BASE: "http://127.0.0.1:3199/oauth2",
    },
  },
});
