// Step 7 done-when: the quote shows on the builder's page with its number, value, sent date and PDF.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";
import { PDF_SAMPLE } from "../helpers/photos";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
const OTHER = { email: "sue@example.com", name: "Sue Sales", password: "sales-pass-5678" };
let salesSecret: string;
let otherSecret: string;
let apexId: string;

test.beforeEach(async () => {
  await resetDatabase(db);
  ({ totpSecret: salesSecret } = await createTestUser(db, { ...SALES, role: "SALES" }));
  ({ totpSecret: otherSecret } = await createTestUser(db, { ...OTHER, role: "SALES" }));
  const type = await db.listOption.findFirstOrThrow({ where: { list: "company_type", key: "BUILDER" } });
  ({ id: apexId } = await db.company.create({ data: { name: "Apex Builders", typeId: type.id } }));
});
test.afterAll(() => db.$disconnect());

test("a quote logged under a builder shows its number, value, sent date and PDF", async ({ page, browser }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto(`/companies/${apexId}`);
  await page.getByRole("link", { name: "Log quote" }).click();

  await expect(page.getByLabel("Builder or client")).toHaveValue(apexId);
  await expect(page.getByLabel("Revision")).toHaveValue("A");
  await expect(page.getByLabel("Status")).toHaveValue("SENT");
  await page.getByLabel("Quote number").fill("Q-2027-0001");
  await page.getByLabel("Value (AUD ex GST)").fill("48,500");
  await page.getByLabel("Sent date").fill("2027-01-10");
  await page.getByLabel("MS Softech V6 reference").fill("JOB-8812");
  await page.getByLabel("Quote PDF").setInputFiles({ name: "Q-2027-0001.pdf", mimeType: "application/pdf", buffer: PDF_SAMPLE });
  await page.getByRole("button", { name: "Save quote" }).click();

  await expect(page).toHaveURL(new RegExp(`/companies/${apexId}(#quotes)?$`));
  const quotes = page.getByRole("table", { name: "Quotes" });
  const row = quotes.getByRole("row", { name: /Q-2027-0001/ });
  await expect(row).toContainText("Q-2027-0001");
  await expect(row).toContainText("A");
  await expect(row).toContainText("$48,500.00");
  await expect(row).toContainText("Sent");
  await expect(row).toContainText("10/01/2027");

  const pdfLink = row.getByRole("link", { name: "PDF of Q-2027-0001 Rev A" });
  const href = (await pdfLink.getAttribute("href"))!;
  const pdf = await page.request.get(href);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect(Buffer.from(await pdf.body())).toEqual(PDF_SAMPLE);

  // Another salesperson sees neither the quote nor its PDF.
  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await logIn(other, OTHER.email, OTHER.password, otherSecret);
  await other.goto(`/companies/${apexId}`);
  await expect(other.getByText("No quotes yet.")).toBeVisible();
  expect((await other.request.get(href)).status()).toBe(404);
  await ctx.close();
});

test("a quote file must be a PDF", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto(`/quotes/new?companyId=${apexId}`);
  await page.getByLabel("Quote number").fill("Q-2027-0002");
  await page.getByLabel("Value (AUD ex GST)").fill("10000");
  await page.getByLabel("Quote PDF").setInputFiles({ name: "quote.pdf", mimeType: "application/pdf", buffer: Buffer.from("not really a pdf") });
  await page.getByRole("button", { name: "Save quote" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("quote.pdf is not a PDF.");
  expect(await db.quote.count()).toBe(0);
});
