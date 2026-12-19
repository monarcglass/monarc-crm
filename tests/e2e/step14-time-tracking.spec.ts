// Step 14 done-when: a worker opens their own link on a phone, and with their PIN clocks on
// to a job and off again without logging in to the CRM. A wrong PIN records nothing. The
// director sees the hours on the week's timesheet and can correct them; accounts can see
// them but not correct them.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestJob, createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const DIRECTOR = { email: "dana@example.com", name: "Dana Director", password: "director-pass-123" };
const ACCOUNTS = { email: "ali@example.com", name: "Ali Accounts", password: "accounts-pass-123" };
let directorSecret: string, accountsSecret: string, jobId: string;

const sydneyDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(d);

test.beforeEach(async () => {
  await resetDatabase(db);
  ({ totpSecret: directorSecret } = await createTestUser(db, { ...DIRECTOR, role: "DIRECTOR" }));
  ({ totpSecret: accountsSecret } = await createTestUser(db, { ...ACCOUNTS, role: "ACCOUNTS" }));
  const typeId = (await db.listOption.findUniqueOrThrow({ where: { list_key: { list: "company_type", key: "BUILDER" } } })).id;
  const apex = await db.company.create({ data: { name: "Apex Builders", typeId } });
  ({ id: jobId } = await createTestJob(db, { number: "J-2027-0001", companyId: apex.id }));
});
test.afterAll(() => db.$disconnect());

test("a worker clocks on and off from their link with a PIN, and the director sees and corrects the hours", async ({ page }) => {
  // The director adds the worker and gets their private link.
  await logIn(page, DIRECTOR.email, DIRECTOR.password, directorSecret);
  await page.goto("/settings/workers");
  await page.getByLabel("Name").fill("Wes Worker");
  await page.getByLabel("4-digit PIN").fill("4821");
  await page.getByRole("button", { name: "Add worker" }).click();
  const link = await page.getByTestId("worker-link").textContent();
  expect(link).toMatch(/\/clock\/[A-Za-z0-9_-]{32}$/);

  // On site: no CRM session at all.
  await page.context().clearCookies();
  await page.goto(new URL(link!).pathname);
  await expect(page).toHaveURL(/\/clock\//);
  await expect(page.getByRole("heading", { name: "Wes Worker" })).toBeVisible();
  await expect(page.getByTestId("clock-status")).toHaveText("Not clocked on");

  await page.getByLabel("Job").selectOption({ label: "J-2027-0001 · Apex Builders" });
  await page.getByLabel("PIN").fill("1111");
  await page.getByRole("button", { name: "Clock on" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Wrong PIN" })).toBeVisible();
  expect(await db.timeEntry.count()).toBe(0);

  await page.getByLabel("PIN").fill("4821");
  await page.getByRole("button", { name: "Clock on" }).click();
  await expect(page.getByRole("status")).toContainText("Clocked on at");
  await expect(page.getByTestId("clock-status")).toContainText("Clocked on to job J-2027-0001");

  // Pretend the day has gone by: clocked on 8½ hours ago.
  const entry = await db.timeEntry.findFirstOrThrow();
  const clockOnAt = new Date(Date.now() - 510 * 60_000);
  await db.timeEntry.update({ where: { id: entry.id }, data: { clockOnAt } });

  await page.reload();
  await page.getByLabel("Unpaid break (minutes)").fill("30");
  await page.getByLabel("PIN").fill("4821");
  await page.getByRole("button", { name: "Clock off" }).click();
  await expect(page.getByRole("status")).toContainText("8.00 hours on job J-2027-0001");
  await expect(page.getByTestId("clock-status")).toHaveText("Not clocked on");

  // Back in the office.
  await logIn(page, DIRECTOR.email, DIRECTOR.password, directorSecret);
  await page.goto(`/timesheets?week=${sydneyDate(clockOnAt)}`);
  const totals = page.getByRole("table", { name: "Hours by worker" });
  await expect(totals).toContainText("Wes Worker");
  await expect(totals).toContainText("8.00");
  await expect(page.getByRole("table", { name: "Time entries" })).toContainText("J-2027-0001");

  await page.getByRole("link", { name: "Correct" }).click();
  await page.getByLabel("Break (minutes)").fill("60");
  await page.getByRole("button", { name: "Save correction" }).click();
  await expect(page).toHaveURL(/\/timesheets\?week=/);
  await expect(totals).toContainText("7.50");
  await expect(page.getByRole("table", { name: "Time entries" })).toContainText("(corrected)");

  await page.goto(`/jobs/${jobId}`);
  await expect(page.getByTestId("job-hours")).toHaveText("7.50");
});

test("accounts sees the hours but cannot correct them or manage workers", async ({ page }) => {
  const worker = await db.worker.create({ data: { name: "Wes Worker", linkTokenHash: "x", pinHash: "x" } });
  const clockOffAt = new Date(Date.now() - 60 * 60_000);
  const entry = await db.timeEntry.create({
    data: { workerId: worker.id, jobId, clockOnAt: new Date(clockOffAt.getTime() - 4 * 3_600_000), clockOffAt },
  });
  await logIn(page, ACCOUNTS.email, ACCOUNTS.password, accountsSecret);
  await page.getByRole("link", { name: "Timesheets" }).click();
  await page.goto(`/timesheets?week=${sydneyDate(entry.clockOnAt)}`);
  await expect(page.getByRole("table", { name: "Hours by worker" })).toContainText("4.00");
  await expect(page.getByRole("link", { name: "Correct" })).toHaveCount(0);

  await page.goto(`/timesheets/${entry.id}`);
  await expect(page).toHaveURL(/\/no-access$/);
  await page.goto("/settings/workers");
  await expect(page).toHaveURL(/\/no-access$/);
});

test("an unknown link shows nothing and asks for a new one", async ({ page }) => {
  await page.goto(`/clock/${"A".repeat(32)}`);
  await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  await expect(page.getByLabel("PIN")).toHaveCount(0);
});
