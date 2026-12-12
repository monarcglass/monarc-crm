// Step 13 done-when: creating a job raises its deposit invoice in MYOB under the
// builder, and a payment recorded in MYOB shows the invoice as Paid on the job.
// MYOB is played by a stand-in server (tests/helpers/fake-myob.ts).
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";
import { startFakeMyob, type FakeMyob } from "../helpers/fake-myob";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const DIRECTOR = { email: "dana@example.com", name: "Dana Director", password: "director-pass-123" };
const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
const ACCOUNTS = { email: "ali@example.com", name: "Ali Accounts", password: "accounts-pass-123" };
const secrets: Record<string, string> = {};
let myob: FakeMyob, apexId: string;

test.beforeAll(async () => { myob = await startFakeMyob(3199); });
test.afterAll(async () => { await myob.close(); await db.$disconnect(); });

test.beforeEach(async () => {
  await resetDatabase(db);
  myob.customers.length = 0;
  myob.invoices.clear();
  secrets.director = (await createTestUser(db, { ...DIRECTOR, role: "DIRECTOR" })).totpSecret;
  secrets.sales = (await createTestUser(db, { ...SALES, role: "SALES" })).totpSecret;
  secrets.accounts = (await createTestUser(db, { ...ACCOUNTS, role: "ACCOUNTS" })).totpSecret;
  await createTestUser(db, { email: "pat@example.com", name: "Pat Manager", password: "pm-pass-123456", role: "PROJECT_MANAGER" });
  const opt = (list: string, key: string) => db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);
  ({ id: apexId } = await db.company.create({ data: { name: "Apex Builders", typeId: await opt("company_type", "BUILDER") } }));
  const sam = await db.user.findUniqueOrThrow({ where: { email: SALES.email } });
  await db.quote.create({
    data: { number: "Q-2027-0001", companyId: apexId, valueCents: 4_850_000, ownerId: sam.id,
      statusId: await opt("quote_status", "SENT"), sentDate: new Date("2027-01-10T00:00:00Z") },
  });
});

test("director connects MYOB; a new job's deposit invoice goes to MYOB and shows Paid once paid", async ({ browser }) => {
  // 1. The director connects MYOB and picks the company file and income account.
  const director = await browser.newPage();
  await logIn(director, DIRECTOR.email, DIRECTOR.password, secrets.director);
  await director.goto("/settings/accounting");
  await expect(director.getByText("Not connected")).toBeVisible();
  await director.getByRole("link", { name: "Connect to MYOB" }).click();
  await expect(director.getByText("MYOB is connected.")).toBeVisible();
  await expect(director.getByText("Connected to MYOB")).toBeVisible();
  await expect(director.getByLabel("Company file")).toHaveValue("cf-1");
  await director.getByLabel("Income account for deposits").fill("4-1000");
  await director.getByRole("button", { name: "Save" }).click();
  await expect(director.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await director.close();

  // 2. Sales accepts the quote and records the deposit: the job's invoice is in MYOB.
  const sales = await browser.newPage();
  await logIn(sales, SALES.email, SALES.password, secrets.sales);
  await sales.goto(`/companies/${apexId}`);
  await sales.getByRole("link", { name: "Accept Q-2027-0001 and record deposit" }).click();
  await sales.getByLabel("Deposit received (AUD inc GST)").fill("14,550");
  await sales.getByLabel("Project manager").selectOption({ label: "Pat Manager (Project manager)" });
  await sales.getByRole("button", { name: "Accept and create job" }).click();
  await expect(sales.getByRole("heading", { name: /^Job / })).toBeVisible();
  await expect(sales.getByTestId("invoice-status")).toHaveText("Unpaid");
  await expect(sales.getByLabel("Deposit invoice")).toContainText("00000001");
  await expect(sales.getByLabel("Deposit invoice")).toContainText("$14,550.00");
  await expect(sales.getByRole("button", { name: "Check payment" })).toHaveCount(0); // sales cannot
  const jobUrl = sales.url();
  await sales.close();

  expect(myob.customers.map((c) => c.CompanyName)).toEqual(["Apex Builders"]);
  const [[uid, sent]] = [...myob.invoices];
  expect((sent.body as { Lines: { Total: number }[] }).Lines[0].Total).toBe(14550);

  // 3. The payment is recorded in MYOB; Accounts checks it from the job.
  myob.pay(uid, "2027-01-20");
  const accounts = await browser.newPage();
  await logIn(accounts, ACCOUNTS.email, ACCOUNTS.password, secrets.accounts);
  await accounts.goto(jobUrl);
  await expect(accounts.getByTestId("invoice-status")).toHaveText("Unpaid");
  await accounts.getByRole("button", { name: "Check payment" }).click();
  await expect(accounts.getByTestId("invoice-status")).toHaveText("Paid 20/01/2027");
  await accounts.close();
});

test("without MYOB connected the job is still created and the invoice can be sent later", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, secrets.sales);
  await page.goto(`/companies/${apexId}`);
  await page.getByRole("link", { name: "Accept Q-2027-0001 and record deposit" }).click();
  await page.getByLabel("Deposit received (AUD inc GST)").fill("14,550");
  await page.getByLabel("Project manager").selectOption({ label: "Pat Manager (Project manager)" });
  await page.getByRole("button", { name: "Accept and create job" }).click();
  await expect(page.getByTestId("invoice-status")).toHaveText("Not sent to MYOB yet");
  await expect(page.getByLabel("Deposit invoice").locator("..").getByRole("alert")).toContainText("not connected");
  expect(myob.invoices.size).toBe(0);
});
