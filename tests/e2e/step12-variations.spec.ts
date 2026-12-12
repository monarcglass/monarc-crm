// Step 12 done-when: an approved $850 variation raises the job value by $850;
// an unapproved one does not.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestJob, createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const PM = { email: "pat@example.com", name: "Pat Manager", password: "pm-pass-123456" };
const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
let pmSecret: string, salesSecret: string, jobId: string;

test.beforeEach(async () => {
  await resetDatabase(db);
  ({ totpSecret: pmSecret } = await createTestUser(db, { ...PM, role: "PROJECT_MANAGER" }));
  ({ totpSecret: salesSecret } = await createTestUser(db, { ...SALES, role: "SALES" }));
  const typeId = (await db.listOption.findUniqueOrThrow({ where: { list_key: { list: "company_type", key: "BUILDER" } } })).id;
  const apex = await db.company.create({ data: { name: "Apex Builders", typeId } });
  ({ id: jobId } = await createTestJob(db, { number: "J-2027-0001", companyId: apex.id })); // $10,000.00
});
test.afterAll(() => db.$disconnect());

const jobValue = (page: import("@playwright/test").Page) => page.getByTestId("job-value");

test("an unapproved $850 variation leaves the job value alone; approving it adds $850", async ({ page }) => {
  await logIn(page, PM.email, PM.password, pmSecret);
  await page.goto(`/jobs/${jobId}`);
  await expect(jobValue(page)).toContainText("$10,000.00");

  await page.getByLabel("What changed").fill("Obscure glass to bathroom window W04");
  await page.getByLabel("Value (AUD ex GST)").fill("850");
  await page.getByLabel("Status").selectOption({ label: "Sent" });
  await page.getByRole("button", { name: "Add variation" }).click();

  const table = page.getByRole("table", { name: "Variations" });
  await expect(table).toContainText("V01");
  await expect(table).toContainText("$850.00");
  await expect(jobValue(page)).toContainText("$10,000.00");
  await expect(page.getByText("Awaiting approval")).toBeVisible();

  await page.getByRole("link", { name: "Change status" }).click();
  await expect(page.getByRole("heading", { name: "V01: $850.00" })).toBeVisible();
  await page.getByLabel("Status").selectOption({ label: "Approved" });
  await expect(page.getByLabel("Date approved")).toHaveValue(/\d{4}-\d{2}-\d{2}/);
  await page.getByRole("button", { name: "Save status" }).click();

  await expect(page).toHaveURL(new RegExp(`/jobs/${jobId}$|/jobs/${jobId}#`));
  await expect(table).toContainText("Approved");
  await expect(jobValue(page)).toContainText("$10,850.00");

  await page.goto("/jobs");
  await expect(page.getByRole("table", { name: "Jobs" })).toContainText("$10,850.00");
});

test("sales can see variations but not add them", async ({ page }) => {
  const pm = await db.user.findUniqueOrThrow({ where: { email: PM.email } });
  const status = await db.listOption.findUniqueOrThrow({ where: { list_key: { list: "variation_status", key: "APPROVED" } } });
  await db.variation.create({
    data: { jobId, number: 1, description: "Extra pane", valueCents: 85_000, statusId: status.id, approvedOn: new Date(), createdById: pm.id },
  });
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto(`/jobs/${jobId}`);
  await expect(jobValue(page)).toContainText("$10,850.00");
  await expect(page.getByRole("table", { name: "Variations" })).toContainText("Extra pane");
  await expect(page.getByRole("button", { name: "Add variation" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Change status" })).toHaveCount(0);
});
