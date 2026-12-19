// Hours: staff clock on and off from their phone; the director sees everyone's
// hours, fixes a forgotten clock-off and downloads the week for payroll.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";
import { sydneyDate, sydneyToUtc, weekStart, addDays } from "../../src/modules/timesheets/time";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const IVY = { email: "ivy@example.com", name: "Ivy Installer", password: "installer-pass-123" };
const DIRECTOR = { email: "dana@example.com", name: "Dana Director", password: "director-pass-123" };
let ivySecret: string, directorSecret: string, ivyId: string;

test.beforeEach(async () => {
  await resetDatabase(db);
  ({ totpSecret: ivySecret, user: { id: ivyId } } = await createTestUser(db, { ...IVY, role: "INSTALLER" }));
  ({ totpSecret: directorSecret } = await createTestUser(db, { ...DIRECTOR, role: "DIRECTOR" }));
});
test.afterAll(() => db.$disconnect());

test("an installer clocks on and off from the home page and sees the shift in their hours", async ({ page }) => {
  await logIn(page, IVY.email, IVY.password, ivySecret);
  const card = page.getByRole("region", { name: "Clock on and off" });
  await expect(card.getByRole("status")).toHaveText("Clocked off");

  await card.getByRole("button", { name: "Clock on" }).click();
  await expect(card.getByRole("status")).toContainText("Clocked on since");
  await expect(card.getByRole("button", { name: "Clock off" })).toBeVisible();

  // Still on after a reload: the shift is saved, not just shown.
  await page.reload();
  await expect(card.getByRole("status")).toContainText("Clocked on since");

  await card.getByRole("button", { name: "Clock off" }).click();
  await expect(card.getByRole("status")).toHaveText("Clocked off");
  expect(await db.timeEntry.count({ where: { userId: ivyId, clockOff: { not: null } } })).toBe(1);

  await card.getByRole("link", { name: "My hours" }).click();
  await expect(page.getByRole("heading", { name: /My shifts/ })).toBeVisible();
  await expect(page.getByRole("table", { name: "Shifts" }).getByRole("row").filter({ hasText: /\d{2}\/\d{2}\/\d{4}/ })).toHaveCount(1);
  // Staff see only their own hours and cannot correct them.
  await expect(page.getByRole("table", { name: "Everyone's hours" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Edit shift/ })).toHaveCount(0);
  await page.goto(`/time/shifts/new?user=${ivyId}`);
  await expect(page).toHaveURL(/\/no-access/);
});

test("the director sees who is on, fixes a forgotten clock-off and downloads the week", async ({ page }) => {
  // Ivy clocked on at 7:00 am yesterday (or earlier this week) and forgot to clock off.
  const today = sydneyDate(new Date());
  const monday = weekStart(today);
  const day = today === monday ? addDays(monday, -7) : addDays(today, -1);
  await db.timeEntry.create({ data: { userId: ivyId, clockOn: sydneyToUtc(day, "07:00") } });

  await logIn(page, DIRECTOR.email, DIRECTOR.password, directorSecret);
  await page.getByRole("link", { name: "Hours", exact: true }).click();
  if (day < monday) await page.getByRole("link", { name: "← Previous" }).click();

  const team = page.getByRole("table", { name: "Everyone's hours" });
  const ivyRow = team.getByRole("row", { name: /Ivy Installer/ });
  await expect(ivyRow).toContainText("On now");

  await ivyRow.getByRole("link", { name: "Ivy Installer" }).click();
  await expect(page.getByRole("heading", { name: /Ivy Installer's shifts/ })).toBeVisible();
  await page.getByRole("link", { name: /^Edit shift/ }).click();

  await expect(page.getByLabel("Clock on")).toHaveValue("07:00");
  await page.getByLabel("Clock off").fill("15:30");
  await page.getByRole("button", { name: "Save shift" }).click();

  await expect(page.getByTestId("shifts-total")).toHaveText("8h 30m");
  await expect(page.getByText("Corrected by Dana Director")).toBeVisible();
  await expect(team.getByRole("row", { name: /Ivy Installer/ })).not.toContainText("On now");
  await expect(team.getByRole("row", { name: /Ivy Installer/ })).toContainText("8h 30m");

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download week (CSV)" }).click();
  const csv = await (await download).createReadStream().then(async (s) => {
    let text = "";
    for await (const chunk of s) text += chunk;
    return text;
  });
  expect(csv).toContain("Ivy Installer,Installer");
  expect(csv).toContain("7:00 am,3:30 pm,8.50");
});
