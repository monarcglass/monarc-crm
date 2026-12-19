// Step 11 done-when: marking a quote Accepted and recording the deposit creates
// a job linked to the builder, with the quote's number, value and PDF.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";
import { PDF_SAMPLE } from "../helpers/photos";
import { saveDocument } from "../../src/modules/files/service";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
process.env.FILE_STORAGE_DIR = "storage-test";
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
const PM = { email: "pat@example.com", name: "Pat Manager", password: "pm-pass-123456" };
let salesSecret: string;
let pmSecret: string;
let apexId: string;
const year = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date()).slice(0, 4);

test.beforeEach(async () => {
  await resetDatabase(db);
  const { user, totpSecret } = await createTestUser(db, { ...SALES, role: "SALES" });
  salesSecret = totpSecret;
  ({ totpSecret: pmSecret } = await createTestUser(db, { ...PM, role: "PROJECT_MANAGER" }));
  const opt = (list: string, key: string) =>
    db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);
  ({ id: apexId } = await db.company.create({ data: { name: "Apex Builders", typeId: await opt("company_type", "BUILDER") } }));
  const contact = await db.contact.create({ data: { firstName: "Ben", lastName: "Build", phone: "0400", companyId: apexId } });
  const lead = await db.lead.create({
    data: { contactId: contact.id, companyId: apexId, sourceId: await opt("lead_source", "BUILDER"), stageId: await opt("lead_stage", "FOLLOW_UP"), ownerId: user.id },
  });
  const q = await db.quote.create({
    data: {
      number: "Q-2027-0001", companyId: apexId, leadId: lead.id, valueCents: 4_850_000, ownerId: user.id,
      statusId: await opt("quote_status", "SENT"), sentDate: new Date("2027-01-10T00:00:00Z"),
    },
  });
  await saveDocument({ bytes: PDF_SAMPLE, fileName: "Q-2027-0001.pdf", contentType: "application/pdf", ext: "pdf", uploadedById: user.id, quoteId: q.id });
  await db.quote.create({
    data: {
      number: "Q-2027-0002", companyId: apexId, valueCents: 900_000, ownerId: user.id,
      statusId: await opt("quote_status", "SENT"), sentDate: new Date("2027-01-12T00:00:00Z"),
    },
  });
});
test.afterAll(() => db.$disconnect());

test("accepting a quote and recording the deposit creates the job", async ({ page, browser }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto(`/companies/${apexId}`);
  await page.getByRole("link", { name: "Accept Q-2027-0001 and record deposit" }).click();

  await expect(page.getByRole("heading", { name: "Accept Q-2027-0001 Rev A" })).toBeVisible();
  await page.getByLabel("Deposit received (AUD inc GST)").fill("14,550");
  await expect(page.getByLabel("Project manager")).toHaveValue(/.+/);
  await page.getByLabel("Project manager").selectOption({ label: "Pat Manager (Project manager)" });
  await page.getByRole("button", { name: "Accept and create job" }).click();

  // The new job carries the builder and the quote's number, value and PDF.
  await expect(page.getByRole("heading", { name: `Job J-${year}-0001` })).toBeVisible();
  const details = page.getByRole("definition");
  await expect(details.filter({ hasText: "Apex Builders" })).toHaveCount(1);
  await expect(page.getByLabel("Job details")).toContainText("Deposit received");
  await expect(page.getByLabel("Job details")).toContainText("$48,500.00 ex GST");
  await expect(page.getByLabel("Job details")).toContainText("Q-2027-0001 Rev A");
  await expect(page.getByLabel("Job details")).toContainText("$14,550.00 received");
  await expect(page.getByLabel("Job details")).toContainText("Pat Manager");
  // The person who made the enquiry is already on the job.
  await expect(page.getByRole("table", { name: "People on this job" })).toContainText("Ben Build");
  const pdf = await page.request.get((await page.getByRole("link", { name: "Open quote PDF" }).getAttribute("href"))!);
  expect(Buffer.from(await pdf.body())).toEqual(PDF_SAMPLE);

  // The quote is Accepted and links to its job on the builder's page; the lead is Won.
  await page.goto(`/companies/${apexId}`);
  const accepted = page.getByRole("region", { name: "Accepted quotes" });
  await expect(accepted).toContainText("Q-2027-0001");
  await expect(accepted.getByRole("link", { name: `Job J-${year}-0001` })).toBeVisible();
  const lead = await db.lead.findFirstOrThrow({ include: { stage: true } });
  expect(lead.stage.key).toBe("WON");

  // Decline the other quote from the same page.
  await page.getByRole("button", { name: "Mark Q-2027-0002 declined" }).click();
  await expect(page.getByRole("region", { name: "Declined quotes" })).toContainText("Q-2027-0002");

  // The project manager sees the job and its quote PDF.
  const ctx = await browser.newContext();
  const pm = await ctx.newPage();
  await logIn(pm, PM.email, PM.password, pmSecret);
  await pm.getByRole("link", { name: "Jobs" }).click();
  await pm.getByRole("link", { name: `J-${year}-0001` }).click();
  await expect(pm.getByLabel("Job details")).toContainText("$48,500.00 ex GST");
  const pmPdf = await pm.request.get((await pm.getByRole("link", { name: "Open quote PDF" }).getAttribute("href"))!);
  expect(pmPdf.status()).toBe(200);
  await ctx.close();
});

test("the deposit is required", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  const q = await db.quote.findFirstOrThrow({ where: { number: "Q-2027-0001" } });
  await page.goto(`/quotes/${q.id}/accept`);
  await page.locator("main form").evaluate((f) => f.setAttribute("novalidate", ""));
  await page.getByRole("button", { name: "Accept and create job" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Enter the deposit received, in dollars.");
  expect(await db.job.count()).toBe(0);
});
