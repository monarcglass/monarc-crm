// Step 14 done-when: a worker opens their own link on a phone, and with their PIN clocks on
// to a job and off again without logging in to the CRM. A wrong PIN records nothing. The
// director sees the hours on the week's timesheet and can correct them; accounts can see
// them but not correct them. Pay rates and labour cost are for the director only.
import { createHash } from "node:crypto";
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
  await page.getByLabel("Pay rate ($ per hour)").fill("45.50");
  await page.getByLabel("On-cost (%)").fill("35");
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
  await expect(totals).toContainText("$491.40"); // 8 h × $45.50 × 1.35
  await expect(page.getByRole("table", { name: "Time entries" })).toContainText("J-2027-0001");

  await page.getByRole("link", { name: "Correct" }).click();
  await page.getByLabel("Break (minutes)").fill("60");
  await page.getByRole("button", { name: "Save correction" }).click();
  await expect(page).toHaveURL(/\/timesheets\?week=/);
  await expect(totals).toContainText("7.50");
  await expect(totals).toContainText("$460.69"); // 7.5 h × $45.50 × 1.35
  await expect(page.getByRole("table", { name: "Time entries" })).toContainText("(corrected)");

  await page.goto(`/jobs/${jobId}`);
  await expect(page.getByTestId("job-hours")).toHaveText("7.50");
  await expect(page.getByTestId("job-labour")).toHaveText("$460.69");

  // The director changes the rate on the worker's page.
  await page.goto("/settings/workers");
  await expect(page.getByRole("table", { name: "Workers" })).toContainText("$45.50/h + 35%");
  await page.getByRole("link", { name: "Wes Worker" }).click();
  await expect(page.getByRole("heading", { name: "Wes Worker" })).toBeVisible();
  await page.getByLabel("Pay rate ($ per hour)").fill("48");
  await page.getByLabel("On-cost (%)").fill("18");
  await page.getByRole("button", { name: "Save pay rate" }).click();
  await expect(page.getByTestId("pay-rate")).toHaveText("$48.00 per hour + 18% on-cost = $56.64 per hour all-in");
  // Time already worked keeps the rate it was worked at.
  await page.goto(`/jobs/${jobId}`);
  await expect(page.getByTestId("job-labour")).toHaveText("$460.69");
});

test("accounts sees the hours but cannot correct them or manage workers", async ({ page }) => {
  const worker = await db.worker.create({ data: { name: "Wes Worker", linkTokenHash: "x", pinHash: "x", payRateCents: 4550, onCostBasisPoints: 3500 } });
  const clockOffAt = new Date(Date.now() - 60 * 60_000);
  const entry = await db.timeEntry.create({
    data: { workerId: worker.id, jobId, clockOnAt: new Date(clockOffAt.getTime() - 4 * 3_600_000), clockOffAt, payRateCents: 4550, onCostBasisPoints: 3500 },
  });
  await logIn(page, ACCOUNTS.email, ACCOUNTS.password, accountsSecret);
  await page.getByRole("link", { name: "Timesheets" }).click();
  await page.goto(`/timesheets?week=${sydneyDate(entry.clockOnAt)}`);
  await expect(page.getByRole("table", { name: "Hours by worker" })).toContainText("4.00");
  await expect(page.getByRole("link", { name: "Correct" })).toHaveCount(0);
  // No pay: no cost column, no dollar amounts, no rate.
  await expect(page.getByRole("columnheader", { name: "Cost" })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("$");
  await page.goto(`/jobs/${jobId}`);
  await expect(page.getByTestId("job-hours")).toHaveText("4.00");
  await expect(page.getByTestId("job-labour")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("182.00"); // 4 h × $45.50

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

test("a correction form left open cannot wipe a clock-off the worker makes meanwhile", async ({ page }) => {
  const worker = await db.worker.create({ data: { name: "Wes Worker", linkTokenHash: "y", pinHash: "y" } });
  const clockOnAt = new Date(Date.now() - 3 * 3_600_000);
  const entry = await db.timeEntry.create({ data: { workerId: worker.id, jobId, clockOnAt } });
  await logIn(page, DIRECTOR.email, DIRECTOR.password, directorSecret);
  await page.goto(`/timesheets/${entry.id}`);
  await expect(page.getByLabel("Clocked off")).toHaveValue("");

  // While the form is open, the worker clocks off on site.
  const clockOffAt = new Date(Date.now() - 60_000);
  await db.timeEntry.update({ where: { id: entry.id }, data: { clockOffAt, breakMinutes: 30 } });

  await page.getByRole("button", { name: "Save correction" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "since clocked off" })).toBeVisible();
  const kept = await db.timeEntry.findUniqueOrThrow({ where: { id: entry.id } });
  expect(kept.clockOffAt).toEqual(clockOffAt);
  expect(kept.breakMinutes).toBe(30);
});

test("the clock page installs on a phone as the MONARC Time app, opening at the worker's own link", async ({ page }) => {
  const token = "B".repeat(32);
  const linkTokenHash = createHash("sha256").update(token).digest("hex");
  const worker = await db.worker.create({ data: { name: "Wes Worker", linkTokenHash, pinHash: "y" } });

  await page.goto(`/clock/${token}`);
  await expect(page).toHaveTitle("MONARC Time");
  await expect(page.getByTestId("install-hint")).toContainText("Put this on your phone");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe(`/clock/${token}/manifest.webmanifest`);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", /clock-icon-apple\.png/);

  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/manifest+json");
  const manifest = await res.json();
  expect(manifest).toMatchObject({ name: "MONARC Time", display: "standalone", start_url: `/clock/${token}`, scope: `/clock/${token}` });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const icon of manifest.icons) {
    const img = await page.request.get(icon.src);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toBe("image/png");
  }

  // No manifest for a link that does not work: unknown, or a worker who has left.
  expect((await page.request.get(`/clock/${"A".repeat(32)}/manifest.webmanifest`)).status()).toBe(404);
  await db.worker.update({ where: { id: worker.id }, data: { active: false } });
  expect((await page.request.get(href!)).status()).toBe(404);
});

test("the clock page catches up when the worker comes back to it, and offers Try again if a clock fails", async ({ page }) => {
  const token = "C".repeat(32);
  const linkTokenHash = createHash("sha256").update(token).digest("hex");
  const worker = await db.worker.create({ data: { name: "Wes Worker", linkTokenHash, pinHash: "y" } });
  await page.goto(`/clock/${token}`);
  await expect(page.getByTestId("clock-status")).toHaveText("Not clocked on");

  // The office clocks him on while the app sits in the background; coming back shows it.
  await db.timeEntry.create({ data: { workerId: worker.id, jobId, clockOnAt: new Date(Date.now() - 3_600_000) } });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("clock-status")).toContainText("Clocked on to job J-2027-0001");

  // No signal: the clock does not go through, and the page says so with a way back.
  await page.getByLabel("PIN").fill("1234");
  await page.context().setOffline(true);
  await page.getByRole("button", { name: /Clock off/ }).click();
  await expect(page.getByRole("heading", { name: "That did not go through" })).toBeVisible();
  await page.context().setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("clock-status")).toContainText("Clocked on to job J-2027-0001");
});
