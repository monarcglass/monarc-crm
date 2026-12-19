// Step 2 done-when: an architect contact links to two companies' jobs and
// shows both in their history. The first test creates the links directly;
// the second links the architect on the job page, as the office does.
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestJob, createTestUser, resetDatabase } from "../helpers/db";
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
    await createTestJob(db, { number, companyId: company.id, contactIds: [ann.id] });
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

test("a project manager links the architect to two builders' jobs on the job page, and takes one off again", async ({ page }) => {
  const { totpSecret } = await createTestUser(db, { email: "pat@example.com", name: "Pat Manager", role: "PROJECT_MANAGER", password: "pm-pass-123456" });
  const type = (key: string) =>
    db.listOption.findUniqueOrThrow({ where: { list_key: { list: "company_type", key } } }).then((o) => o.id);
  const studio = await db.company.create({ data: { name: "Studio Arc", typeId: await type("ARCHITECT") } });
  const apex = await db.company.create({ data: { name: "Apex Builders", typeId: await type("BUILDER") } });
  const coastal = await db.company.create({ data: { name: "Coastal Homes", typeId: await type("BUILDER") } });
  const ann = await db.contact.create({ data: { firstName: "Ann", lastName: "Arch", role: "Architect", phone: "0400 111 222", companyId: studio.id } });
  const job1 = await createTestJob(db, { number: "J-2027-0001", companyId: apex.id });
  const job2 = await createTestJob(db, { number: "J-2027-0002", companyId: coastal.id });

  await logIn(page, "pat@example.com", "pm-pass-123456", totpSecret);
  const people = page.getByRole("table", { name: "People on this job" });
  await page.goto(`/jobs/${job1.id}`);
  // Project managers cannot add contacts, so they are not sent to that screen.
  await expect(page.getByText("Ask sales to add the contact first.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add the contact" })).toHaveCount(0);
  for (const job of [job1, job2]) {
    await page.goto(`/jobs/${job.id}`);
    await expect(page.getByRole("heading", { name: `Job ${job.number}` })).toBeVisible();
    await page.getByLabel("Add a person").selectOption({ label: "Ann Arch (Studio Arc)" });
    await page.getByRole("button", { name: "Add to job" }).click();
    await expect(people).toContainText("Ann Arch");
    await expect(people).toContainText("Studio Arc");
    // Once on the job she is no longer offered.
    await expect(page.getByLabel("Add a person").getByRole("option", { name: "Ann Arch (Studio Arc)" })).toHaveCount(0);
  }

  await people.getByRole("link", { name: "Ann Arch" }).click();
  await expect(page).toHaveURL(new RegExp(`/contacts/${ann.id}$`));
  const history = page.getByRole("table", { name: "History" });
  await expect(history.getByRole("row")).toHaveCount(3); // header + two jobs
  await expect(history).toContainText("Apex Builders");
  await expect(history).toContainText("Coastal Homes");

  await history.getByRole("link", { name: "Job J-2027-0002" }).click();
  await page.getByRole("button", { name: "Remove Ann Arch" }).click();
  await expect(people).toHaveCount(0);
  await page.goto(`/contacts/${ann.id}`);
  await expect(history.getByRole("row")).toHaveCount(2);
  await expect(history).not.toContainText("Coastal Homes");
});

test("sales sees the people on a job but cannot change them", async ({ page }) => {
  const typeId = (await db.listOption.findUniqueOrThrow({ where: { list_key: { list: "company_type", key: "BUILDER" } } })).id;
  const apex = await db.company.create({ data: { name: "Apex Builders", typeId } });
  const ann = await db.contact.create({ data: { firstName: "Ann", lastName: "Arch", phone: "0400 111 222" } });
  const job = await createTestJob(db, { number: "J-2027-0001", companyId: apex.id, contactIds: [ann.id] });

  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto(`/jobs/${job.id}`);
  await expect(page.getByRole("table", { name: "People on this job" })).toContainText("Ann Arch");
  await expect(page.getByRole("button", { name: "Add to job" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Remove/ })).toHaveCount(0);
});
