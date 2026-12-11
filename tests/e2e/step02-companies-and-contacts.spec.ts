// Step 2 done-when: an architect contact links to two companies' jobs and
// shows both in their history. Jobs have no screen until Step 11, so the
// test creates them directly; everything else goes through the screens.
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
const INSTALLER = { email: "ivan@example.com", name: "Ivan Installer", password: "install-pass-12" };
let salesSecret: string;
let installerSecret: string;

test.beforeEach(async () => {
  await resetDatabase(db);
  ({ totpSecret: salesSecret } = await createTestUser(db, { ...SALES, role: "SALES" }));
  ({ totpSecret: installerSecret } = await createTestUser(db, { ...INSTALLER, role: "INSTALLER" }));
});
test.afterAll(() => db.$disconnect());

async function addCompany(page: Page, name: string, type: string) {
  await page.goto("/companies/new");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Type").selectOption({ label: type });
  await page.getByRole("button", { name: "Save company" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("sales adds companies and an architect, who shows both builders' jobs in their history", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);

  await addCompany(page, "Studio Arc", "Architect");
  await page.getByRole("link", { name: "Add contact" }).click();
  await page.getByLabel("First name").fill("Ann");
  await page.getByLabel("Last name").fill("Arch");
  await page.getByLabel("Email").fill("ann@studioarc.com.au");
  await page.getByLabel("Role").fill("Principal architect");
  await expect(page.getByLabel("Company")).toHaveValue(/.+/); // pre-filled with Studio Arc
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ann Arch" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Studio Arc" })).toBeVisible();

  await addCompany(page, "Apex Builders", "Builder");
  await addCompany(page, "Coastal Homes", "Builder");

  // Two jobs, one for each builder, with Ann as the architect.
  const ann = await db.contact.findFirstOrThrow({ where: { email: "ann@studioarc.com.au" } });
  for (const [number, name] of [["J-2027-0001", "Apex Builders"], ["J-2027-0002", "Coastal Homes"]]) {
    const company = await db.company.findFirstOrThrow({ where: { name } });
    await db.job.create({ data: { number, companyId: company.id, contacts: { create: { contactId: ann.id } } } });
  }

  await page.goto("/contacts");
  await page.getByRole("link", { name: "Ann Arch" }).click();
  const history = page.getByRole("table", { name: "History" });
  await expect(history.getByRole("row")).toHaveCount(3); // header + 2 jobs
  await expect(history).toContainText("Job J-2027-0001");
  await expect(history).toContainText("Apex Builders");
  await expect(history).toContainText("Job J-2027-0002");
  await expect(history).toContainText("Coastal Homes");
});

test("a contact needs a phone or email", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto("/contacts/new");
  await page.getByLabel("First name").fill("No");
  await page.getByLabel("Last name").fill("Details");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Enter a phone number or an email.");
  expect(await db.contact.count()).toBe(0);
});

test("an installer cannot open companies or contacts", async ({ page }) => {
  await logIn(page, INSTALLER.email, INSTALLER.password, installerSecret);
  await expect(page.getByRole("link", { name: "Companies" })).toHaveCount(0);
  for (const path of ["/companies", "/companies/new", "/contacts/new"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/no-access$/);
  }
});
