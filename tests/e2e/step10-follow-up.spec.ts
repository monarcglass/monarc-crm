// Step 10 done-when: a quote sent 7 days ago with no answer shows as a reminder for its owner.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
const OTHER = { email: "sue@example.com", name: "Sue Sales", password: "sales-pass-5678" };
let salesSecret: string;
let otherSecret: string;

// Today in Sydney, as the date-only value the app uses.
const todaySydney = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date())}T00:00:00Z`);
const daysAgo = (n: number) => new Date(todaySydney.getTime() - n * 86_400_000);

test.beforeEach(async () => {
  await resetDatabase(db);
  const { user, totpSecret } = await createTestUser(db, { ...SALES, role: "SALES" });
  salesSecret = totpSecret;
  ({ totpSecret: otherSecret } = await createTestUser(db, { ...OTHER, role: "SALES" }));
  const opt = (list: string, key: string) =>
    db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);
  const apex = await db.company.create({ data: { name: "Apex Builders", typeId: await opt("company_type", "BUILDER") } });
  for (const [number, ago] of [["Q-2027-0007", 7], ["Q-2027-0006", 6]] as const) {
    await db.quote.create({
      data: {
        number, companyId: apex.id, valueCents: 4_850_000, ownerId: user.id,
        statusId: await opt("quote_status", "SENT"), sentDate: daysAgo(ago),
      },
    });
  }
});
test.afterAll(() => db.$disconnect());

test("a quote sent 7 days ago with no answer shows as a reminder for its owner", async ({ page, browser }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  const reminders = page.getByRole("region", { name: "Quotes to follow up" });
  await expect(reminders.getByRole("listitem")).toHaveCount(1);
  const item = reminders.getByRole("listitem", { name: "Follow up Q-2027-0007 Rev A" });
  await expect(item).toContainText("Apex Builders");
  await expect(item).toContainText("7 days with no answer");
  await expect(reminders).not.toContainText("Q-2027-0006");

  // Not shown to someone who doesn't own it.
  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await logIn(other, OTHER.email, OTHER.password, otherSecret);
  await expect(other.getByRole("region", { name: "Quotes to follow up" })).toContainText("Nothing to chase");
  await ctx.close();

  // Followed up: it clears and the quote is now Follow-up.
  await item.getByRole("button", { name: "Mark Q-2027-0007 Rev A followed up" }).click();
  await expect(reminders).toContainText("Nothing to chase");
  const q = await db.quote.findFirstOrThrow({ where: { number: "Q-2027-0007" }, include: { status: true } });
  expect(q.status.key).toBe("FOLLOW_UP");
  expect(q.followedUpAt).not.toBeNull();
});
