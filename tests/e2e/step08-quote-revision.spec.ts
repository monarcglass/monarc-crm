// Step 8 done-when: Rev B saves; Rev A keeps its own value and PDF; builder totals count Rev B only.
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
let salesSecret: string;
let apexId: string;
const PDF_A = Buffer.concat([PDF_SAMPLE, Buffer.from("rev-a")]);
const PDF_B = Buffer.concat([PDF_SAMPLE, Buffer.from("rev-b")]);

test.beforeEach(async () => {
  await resetDatabase(db);
  const { user, totpSecret } = await createTestUser(db, { ...SALES, role: "SALES" });
  salesSecret = totpSecret;
  const opt = (list: string, key: string) =>
    db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);
  ({ id: apexId } = await db.company.create({ data: { name: "Apex Builders", typeId: await opt("company_type", "BUILDER") } }));
  const revA = await db.quote.create({
    data: {
      number: "Q-2027-0001", revision: "A", companyId: apexId, valueCents: 4_850_000,
      statusId: await opt("quote_status", "SENT"), sentDate: new Date("2027-01-10T00:00:00Z"), ownerId: user.id,
    },
  });
  await saveDocument({ bytes: PDF_A, fileName: "Q-2027-0001-A.pdf", contentType: "application/pdf", ext: "pdf", uploadedById: user.id, quoteId: revA.id });
});
test.afterAll(() => db.$disconnect());

test("Rev B saves, Rev A keeps its value and PDF, and totals count Rev B only", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto(`/companies/${apexId}`);
  await expect(page.getByRole("group", { name: "Quoted" })).toContainText("$48,500");

  await page.getByRole("link", { name: "New revision of Q-2027-0001" }).click();
  await expect(page.getByRole("heading", { name: "New revision of Q-2027-0001" })).toBeVisible();
  await expect(page.getByLabel("Quote number")).toHaveValue("Q-2027-0001");
  await expect(page.getByLabel("Revision")).toHaveValue("B");
  await expect(page.getByLabel("Builder or client")).toHaveValue("Apex Builders");
  await page.getByLabel("Value (AUD ex GST)").fill("46,200");
  await page.getByLabel("Sent date").fill("2027-01-20");
  await page.getByLabel("Quote PDF").setInputFiles({ name: "Q-2027-0001-B.pdf", mimeType: "application/pdf", buffer: PDF_B });
  await page.getByRole("button", { name: "Save Rev B" }).click();

  await expect(page).toHaveURL(new RegExp(`/companies/${apexId}$`));
  const table = page.getByRole("region", { name: "Sent quotes" });
  const rowB = table.getByRole("row").filter({ hasText: "$46,200.00" });
  const rowA = table.getByRole("row").filter({ hasText: "$48,500.00" });
  await expect(rowB).toContainText("B");
  await expect(rowB).toContainText("20/01/2027");
  await expect(rowA).toContainText("A (superseded)");
  await expect(rowA.getByRole("link", { name: /New revision/ })).toHaveCount(0);
  await expect(rowB.getByRole("link", { name: "New revision of Q-2027-0001" })).toBeVisible();

  // Each revision opens its own PDF.
  const pdfA = await page.request.get((await rowA.getByRole("link", { name: "PDF of Q-2027-0001 Rev A" }).getAttribute("href"))!);
  const pdfB = await page.request.get((await rowB.getByRole("link", { name: "PDF of Q-2027-0001 Rev B" }).getAttribute("href"))!);
  expect(Buffer.from(await pdfA.body())).toEqual(PDF_A);
  expect(Buffer.from(await pdfB.body())).toEqual(PDF_B);

  // Totals count Rev B only.
  const quoted = page.getByRole("group", { name: "Quoted" });
  await expect(quoted).toContainText("$46,200");
  await expect(quoted).toContainText("1 quote");
});
