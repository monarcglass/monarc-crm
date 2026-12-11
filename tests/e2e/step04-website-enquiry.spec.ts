// Step 4 done-when: submitting the website form creates a lead with source
// "Website" within 1 minute.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const DIRECTOR = { email: "director@example.com", name: "Dana Director", password: "director-pass-123" };
const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
let directorSecret: string;
let salesSecret: string;

test.beforeEach(async () => {
  await resetDatabase(db);
  ({ totpSecret: directorSecret } = await createTestUser(db, { ...DIRECTOR, role: "DIRECTOR" }));
  ({ totpSecret: salesSecret } = await createTestUser(db, { ...SALES, role: "SALES" }));
});
test.afterAll(() => db.$disconnect());

test("a website enquiry becomes a Website lead for the chosen owner within a minute", async ({ page, browser }) => {
  // The director sends website enquiries to Sam and gets the form link.
  await logIn(page, DIRECTOR.email, DIRECTOR.password, directorSecret);
  await page.goto("/settings/website");
  await page.getByLabel("Website enquiries go to").selectOption({ label: "Sam Sales (Sales / estimator)" });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await expect(page.getByLabel("Embed code")).toHaveValue(/<iframe src="http:\/\/localhost:\d+\/enquire"/);
  const formUrl = (await page.getByTestId("form-url").textContent())!;

  // A member of the public, not logged in, submits the form.
  const visitor = await browser.newContext();
  const form = await visitor.newPage();
  const submittedAt = Date.now();
  await form.goto(formUrl);
  await form.getByLabel("First name").fill("Hana");
  await form.getByLabel("Last name").fill("Home");
  await form.getByLabel("Email").fill("hana@example.com");
  await form.getByLabel("Phone").fill("0400 123 456");
  await form.getByLabel("Project suburb").fill("Mosman");
  await form.getByLabel("Tell us about your project").fill("Bifold doors to the deck.");
  await form.getByRole("button", { name: "Send enquiry" }).click();
  await expect(form.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await visitor.close();

  const lead = await db.lead.findFirstOrThrow({ include: { source: true, owner: true } });
  expect(lead.source.label).toBe("Website");
  expect(lead.owner.email).toBe(SALES.email);
  expect(lead.createdAt.getTime() - submittedAt).toBeLessThan(60_000);

  // Sam sees it on the board in New enquiry.
  await page.context().clearCookies();
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto("/leads");
  const column = page.getByRole("region", { name: "New enquiry" });
  await expect(column).toContainText("Hana Home");
  await expect(column).toContainText("Website");
});

test("the website form asks for a way to reply", async ({ page }) => {
  await page.goto("/enquire");
  await page.getByLabel("First name").fill("Hana");
  await page.getByLabel("Last name").fill("Home");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Please enter an email or phone number so we can reply.");
  expect(await db.lead.count()).toBe(0);
});

test("sales cannot open website settings", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto("/settings/website");
  await expect(page).toHaveURL(/\/no-access$/);
});

test("only the MONARC website can embed the enquiry form; other pages cannot be embedded", async ({ request }) => {
  const form = await request.get("/enquire");
  expect(form.headers()["content-security-policy"]).toBe(
    "frame-ancestors 'self' https://monarc.au https://www.monarc.au",
  );
  expect(form.headers()["x-frame-options"]).toBeUndefined();

  for (const path of ["/login", "/leads", "/settings/website"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.headers()["content-security-policy"]).toBe("frame-ancestors 'none'");
    expect(res.headers()["x-frame-options"]).toBe("DENY");
  }
});
