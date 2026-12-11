// Step 3 done-when: a lead saved with source "Architect" appears in the New enquiry column.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
let salesSecret: string;
let contactId: string;

test.beforeEach(async () => {
  await resetDatabase(db);
  ({ totpSecret: salesSecret } = await createTestUser(db, { ...SALES, role: "SALES" }));
  const type = await db.listOption.findFirstOrThrow({ where: { list: "company_type", key: "ARCHITECT" } });
  const studio = await db.company.create({ data: { name: "Studio Arc", typeId: type.id } });
  ({ id: contactId } = await db.contact.create({
    data: { firstName: "Ann", lastName: "Arch", email: "ann@studioarc.com.au", companyId: studio.id },
  }));
});
test.afterAll(() => db.$disconnect());

test("an enquiry with source Architect appears in the New enquiry column", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);

  await page.goto(`/contacts/${contactId}`);
  await page.getByRole("link", { name: "Log enquiry" }).click();
  await expect(page.getByLabel("Contact")).toHaveValue(contactId);
  await page.getByLabel("Source").selectOption({ label: "Architect" });
  await page.getByLabel("Estimated value (AUD ex GST)").fill("45,000");
  await page.getByLabel("Next action date").fill("2027-01-15");
  await page.getByLabel("Notes").fill("Double-height glazing, Mosman.");
  await page.getByRole("button", { name: "Save enquiry" }).click();

  await expect(page).toHaveURL(/\/leads$/);
  const newEnquiry = page.getByRole("region", { name: "New enquiry" });
  await expect(newEnquiry.locator(".lead-card")).toHaveCount(1);
  await expect(newEnquiry).toContainText("Ann Arch");
  await expect(newEnquiry).toContainText("Studio Arc");
  await expect(newEnquiry).toContainText("Architect · $45,000");
  await expect(newEnquiry).toContainText("Next action 15/01/2027");
  for (const other of ["Site measure booked", "Quoting", "Quote sent", "Follow-up", "Won", "Lost"]) {
    await expect(page.getByRole("region", { name: other }).locator(".lead-card")).toHaveCount(0);
  }
});

test("an enquiry needs a source", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto("/leads/new");
  await page.getByLabel("Contact").selectOption(contactId);
  // Skip the browser's own check to prove the server refuses it too.
  await page.locator("main form").evaluate((f) => f.setAttribute("novalidate", ""));
  await page.getByRole("button", { name: "Save enquiry" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Choose where the enquiry came from.");
  expect(await db.lead.count()).toBe(0);
});
