// Step 9 done-when: the builder page lists all their quotes by status, with
// totals quoted, won and lost, and the win rate.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
let salesSecret: string;
let apexId: string;

test.beforeEach(async () => {
  await resetDatabase(db);
  const { user, totpSecret } = await createTestUser(db, { ...SALES, role: "SALES" });
  salesSecret = totpSecret;
  const opt = (list: string, key: string) =>
    db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);
  ({ id: apexId } = await db.company.create({ data: { name: "Apex Builders", typeId: await opt("company_type", "BUILDER") } }));
  const rows: [string, string, number, string][] = [
    ["Q-2027-0001", "A", 50_000, "SENT"],
    ["Q-2027-0001", "B", 40_000, "ACCEPTED"],
    ["Q-2027-0002", "A", 20_000, "ACCEPTED"],
    ["Q-2027-0003", "A", 60_000, "DECLINED"],
    ["Q-2027-0004", "A", 10_000, "SENT"],
  ];
  for (const [number, revision, dollars, status] of rows) {
    await db.quote.create({
      data: {
        number, revision, companyId: apexId, valueCents: dollars * 100, ownerId: user.id,
        statusId: await opt("quote_status", status), sentDate: new Date("2027-01-10T00:00:00Z"),
      },
    });
  }
});
test.afterAll(() => db.$disconnect());

test("the builder page lists every quote by status with totals and win rate", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto(`/companies/${apexId}`);

  const tile = (name: string) => page.getByRole("group", { name });
  await expect(tile("Quoted")).toContainText("$130,000");
  await expect(tile("Quoted")).toContainText("4 quotes");
  await expect(tile("Won")).toContainText("$60,000");
  await expect(tile("Won")).toContainText("2 quotes");
  await expect(tile("Lost")).toContainText("$60,000");
  await expect(tile("Lost")).toContainText("1 quote");
  await expect(tile("Win rate")).toContainText("67%");
  await expect(tile("Win rate")).toContainText("50% by value");

  const groups = page.locator("section.quote-group h3");
  await expect(groups).toHaveText([/^Sent · 1 quote · \$10,000\.00/, /^Accepted · 2 quotes · \$60,000\.00/, /^Declined · 1 quote · \$60,000\.00/]);

  const accepted = page.getByRole("region", { name: "Accepted quotes" });
  await expect(accepted.locator("tbody tr")).toHaveCount(3); // Q1 Rev B, Q1 Rev A (superseded), Q2
  await expect(accepted).toContainText("A (superseded)");
  await expect(page.getByRole("region", { name: "Sent quotes" })).toContainText("Q-2027-0004");
  await expect(page.getByRole("region", { name: "Sent quotes" })).not.toContainText("Q-2027-0001");
  await expect(page.getByRole("region", { name: "Declined quotes" })).toContainText("Q-2027-0003");
});
