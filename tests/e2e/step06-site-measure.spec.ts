// Step 6 done-when: on a phone browser, W01 at 1200 × 2400 mm with 2 photos saves against the site.
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";
import { JPEG_STUB, PNG_1X1 } from "../helpers/photos";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
const OTHER = { email: "sue@example.com", name: "Sue Sales", password: "sales-pass-5678" };
let salesSecret: string;
let otherSecret: string;

const opt = (list: string, key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);

test.beforeEach(async () => {
  await resetDatabase(db);
  const { user, totpSecret } = await createTestUser(db, { ...SALES, role: "SALES" });
  salesSecret = totpSecret;
  ({ totpSecret: otherSecret } = await createTestUser(db, { ...OTHER, role: "SALES" }));
  const contact = await db.contact.create({ data: { firstName: "Hana", lastName: "Home", email: "hana@example.com" } });
  await db.lead.create({
    data: {
      contactId: contact.id,
      sourceId: await opt("lead_source", "WEBSITE"),
      stageId: await opt("lead_stage", "SITE_MEASURE_BOOKED"),
      ownerId: user.id,
      notes: "Website enquiry.\nMessage:\nBifold doors to the deck.",
    },
  });
});
test.afterAll(() => db.$disconnect());

test.describe("on a phone", () => {
  test.skip(({ isMobile }) => !isMobile, "This check is for phone browsers.");

  test("W01 at 1200 × 2400 mm with 2 photos saves against the site", async ({ page, browser }) => {
    await logIn(page, SALES.email, SALES.password, salesSecret);

    // From the board to the lead, whose website message is now readable.
    await page.goto("/leads");
    await page.getByRole("link", { name: "Hana Home" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Hana Home" })).toBeVisible();
    await expect(page.getByText("Bifold doors to the deck.")).toBeVisible();

    // Add the site.
    await page.getByLabel("Site address").fill("12 Harbour St, Mosman NSW 2088");
    await page.getByLabel("Job type").selectOption({ label: "Residential" });
    await page.getByLabel("BAL rating").selectOption({ label: "BAL-12.5" });
    await page.getByLabel("Wind region").selectOption({ label: "N2" });
    await page.getByRole("button", { name: "Save site" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "12 Harbour St, Mosman NSW 2088" })).toBeVisible();

    // Measure W01 with two photos.
    await page.getByRole("link", { name: "Add window W01" }).click();
    await expect(page.getByLabel("Code")).toHaveValue("W01");
    await page.getByLabel("Location").fill("Kitchen");
    await page.getByLabel("Width (mm)").fill("1200");
    await page.getByLabel("Height (mm)").fill("2400");
    await page.getByLabel("Wall type").selectOption({ label: "Brick veneer" });
    await page.getByLabel("Photos").setInputFiles([
      { name: "IMG_0001.jpg", mimeType: "image/jpeg", buffer: JPEG_STUB },
      { name: "IMG_0002.png", mimeType: "image/png", buffer: PNG_1X1 },
    ]);
    await expect(page.getByText("2 photos chosen")).toBeVisible();
    await page.getByRole("button", { name: "Save opening" }).click();

    // Back on the site's measure sheet.
    await expect(page.getByRole("status")).toHaveText("W01 saved.");
    const w01 = page.getByRole("listitem", { name: "Opening W01" });
    await expect(w01).toContainText("Kitchen");
    await expect(w01).toContainText("1,200 × 2,400 mm");
    await expect(w01).toContainText("Brick veneer");
    await expect(w01.getByRole("img")).toHaveCount(2);
    await expect(page.getByRole("link", { name: "Add window W02" })).toBeVisible();

    // Saved against the site in the database.
    const site = await db.site.findFirstOrThrow({
      include: { openings: { include: { photos: true } }, jobType: true },
    });
    expect(site.jobType.label).toBe("Residential");
    expect(site.openings).toHaveLength(1);
    expect(site.openings[0]).toMatchObject({ code: "W01", widthMm: 1200, heightMm: 2400 });
    expect(site.openings[0].photos).toHaveLength(2);

    // The photo opens for its owner, but not for another salesperson.
    const photoId = site.openings[0].photos[1].id;
    const mine = await page.request.get(`/files/${photoId}`);
    expect(mine.status()).toBe(200);
    expect(mine.headers()["content-type"]).toBe("image/png");
    expect(Buffer.from(await mine.body())).toEqual(PNG_1X1);
    // A browser that already has the photo is told so instead of being sent it again.
    const again = await page.request.get(`/files/${photoId}`, { headers: { "If-None-Match": mine.headers()["etag"] } });
    expect(again.status()).toBe(304);

    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    await logIn(other, OTHER.email, OTHER.password, otherSecret);
    expect((await other.request.get(`/files/${photoId}`)).status()).toBe(404);
    await other.goto(`/sites/${site.id}`);
    await expect(other.getByText("This page could not be found.")).toBeVisible();
    await otherContext.close();
  });
});

test("an opening needs its width and height", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  const lead = await db.lead.findFirstOrThrow();
  const site = await db.site.create({
    data: { leadId: lead.id, address: "12 Harbour St", jobTypeId: await opt("job_type", "RESIDENTIAL") },
  });
  await page.goto(`/sites/${site.id}/openings/new?code=W01`);
  await page.locator("main form").evaluate((f) => f.setAttribute("novalidate", ""));
  await page.getByLabel("Location").fill("Kitchen");
  await page.getByLabel("Width (mm)").fill("1200");
  await page.getByRole("button", { name: "Save opening" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("Enter the height in mm.");
  expect(await db.opening.count()).toBe(0);
});
