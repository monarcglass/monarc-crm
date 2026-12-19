// Step 1 done-when: a sales user cannot open settings; the director can;
// a second sales user can be added.
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { generate } from "otplib";
import { createTestUser, resetDatabase } from "../helpers/db";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const DIRECTOR = { email: "director@example.com", name: "Dana Director", password: "director-pass-123" };
let directorSecret: string;

test.beforeEach(async () => {
  await resetDatabase(db);
  ({ totpSecret: directorSecret } = await createTestUser(db, { ...DIRECTOR, role: "DIRECTOR" }));
});
test.afterAll(() => db.$disconnect());

async function enterPassword(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/login/two-factor");
}

async function enterCode(page: Page, secret: string) {
  await page.getByLabel("6-digit code").fill(await generate({ secret }));
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((url) => url.pathname === "/");
}

async function addUser(page: Page, name: string, email: string, role: string, password: string) {
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Role").selectOption({ label: role });
  await page.getByLabel("Temporary password").fill(password);
  await page.getByRole("button", { name: "Add user" }).click();
  await expect(page.getByRole("status")).toHaveText(`Added ${email}.`);
}

test("director can open settings and add two sales users", async ({ page }) => {
  await enterPassword(page, DIRECTOR.email, DIRECTOR.password);
  await enterCode(page, directorSecret);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings: users" })).toBeVisible();

  await addUser(page, "Sam Sales", "sam@example.com", "Sales / estimator", "sam-temp-pass-1");
  await addUser(page, "Sue Sales", "sue@example.com", "Sales / estimator", "sue-temp-pass-1");

  const rows = page.locator("tbody tr", { hasText: "Sales / estimator" });
  await expect(rows).toHaveCount(2);
  expect(await db.user.count({ where: { role: "SALES" } })).toBe(2);
});

test("a new sales user sets up two-factor, then cannot open settings", async ({ page }) => {
  await db.user.create({
    data: {
      email: "sam@example.com",
      name: "Sam Sales",
      role: "SALES",
      passwordHash: await (await import("bcryptjs")).default.hash("sam-temp-pass-1", 4),
    },
  });

  await enterPassword(page, "sam@example.com", "sam-temp-pass-1");
  await expect(page.getByRole("heading", { name: "Set up two-factor" })).toBeVisible();
  await expect(page.getByAltText("Two-factor QR code")).toBeVisible();
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await enterCode(page, secret);

  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await page.goto("/settings/users");
  await expect(page).toHaveURL(/\/no-access$/);
  await expect(page.getByRole("heading", { name: "No access" })).toBeVisible();
  expect((await db.user.findUnique({ where: { email: "sam@example.com" } }))!.totpEnabled).toBe(true);
});

test("login needs both the password and a correct code", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(DIRECTOR.email);
  await page.getByLabel("Password").fill("wrong-password-1");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Email or password is incorrect.");

  await enterPassword(page, DIRECTOR.email, DIRECTOR.password);
  // Password alone does not let you in.
  await page.goto("/settings/users");
  await expect(page).toHaveURL(/\/login$/);

  await enterPassword(page, DIRECTOR.email, DIRECTOR.password);
  const good = await generate({ secret: directorSecret });
  await page.getByLabel("6-digit code").fill(good === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("That code is not right");
});

test("five wrong two-factor codes lock the login, even for the right code", async ({ page }) => {
  await enterPassword(page, DIRECTOR.email, DIRECTOR.password);
  for (let i = 0; i < 4; i++) {
    await page.getByLabel("6-digit code").fill("000000");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText("That code is not right")).toBeVisible();
    await expect.poll(async () => (await db.user.findUniqueOrThrow({ where: { email: DIRECTOR.email } })).failedCodes).toBe(i + 1);
    await expect(page.getByLabel("6-digit code")).toHaveValue(""); // the form clears after each try
  }
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Log in is locked for 15 minutes")).toBeVisible();
  await expect(page.getByLabel("6-digit code")).toHaveValue("");

  await page.getByLabel("6-digit code").fill(await generate({ secret: directorSecret }));
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("Too many wrong codes. Try again in")).toBeVisible();
  await expect(page).toHaveURL(/\/login\/two-factor$/);
  await expect(page.getByLabel("6-digit code")).toHaveValue("");

  // Once the lock has passed, the right code works and clears the count.
  await db.user.update({ where: { email: DIRECTOR.email }, data: { lockedUntil: new Date(Date.now() - 1000) } });
  await enterCode(page, directorSecret);
  const user = await db.user.findUniqueOrThrow({ where: { email: DIRECTOR.email } });
  expect(user).toMatchObject({ failedCodes: 0, lockedUntil: null });
});
