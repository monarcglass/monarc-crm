// Step 5 done-when: dragging a lead to Lost asks for a lost reason and will not save without one.
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createTestUser, resetDatabase } from "../helpers/db";
import { logIn } from "../helpers/login";

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://monarc:monarc@localhost:5432/monarc_test";
process.env.DATABASE_URL = DATABASE_URL;
const db = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

const SALES = { email: "sam@example.com", name: "Sam Sales", password: "sales-pass-1234" };
let salesSecret: string;
let leadId: string;

const option = (list: string, key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } });

test.beforeEach(async () => {
  await resetDatabase(db);
  const { user, totpSecret } = await createTestUser(db, { ...SALES, role: "SALES" });
  salesSecret = totpSecret;
  const contact = await db.contact.create({ data: { firstName: "Hana", lastName: "Home", email: "hana@example.com" } });
  ({ id: leadId } = await db.lead.create({
    data: {
      contactId: contact.id,
      sourceId: (await option("lead_source", "WEBSITE")).id,
      stageId: (await option("lead_stage", "NEW_ENQUIRY")).id,
      ownerId: user.id,
    },
  }));
});
test.afterAll(() => db.$disconnect());

const card = (page: Page) => page.locator(`[data-lead="${leadId}"]`);
const column = (page: Page, name: string) => page.getByRole("region", { name });
const stageKey = async () =>
  (await db.lead.findUniqueOrThrow({ where: { id: leadId }, include: { stage: true } })).stage.key;

test("dragging a lead to Lost asks for a reason and will not save without one", async ({ page, isMobile }) => {
  test.skip(isMobile, "Dragging is a desktop gesture; phones use the Move to list (tested below).");
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto("/leads");

  // An ordinary drag saves straight away.
  await card(page).dragTo(column(page, "Quoting"));
  await expect(column(page, "Quoting").locator(".lead-card")).toHaveCount(1);
  await expect.poll(stageKey).toBe("QUOTING");

  // Dragging to Lost opens the lost-reason box; it cannot be saved empty.
  await card(page).dragTo(column(page, "Lost"));
  const dialog = page.getByRole("dialog", { name: "Why was this lead lost?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Mark as lost" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(column(page, "Quoting").locator(".lead-card")).toHaveCount(1);
  expect(await stageKey()).toBe("QUOTING");

  // With a reason it saves, and the card shows why.
  await card(page).dragTo(column(page, "Lost"));
  await dialog.getByLabel("Lost reason").selectOption({ label: "Went with competitor" });
  await dialog.getByRole("button", { name: "Mark as lost" }).click();
  await expect(column(page, "Lost")).toContainText("Lost: Went with competitor");
  await expect.poll(stageKey).toBe("LOST");
  const saved = await db.lead.findUniqueOrThrow({ where: { id: leadId }, include: { lostReason: true } });
  expect(saved.lostReason?.label).toBe("Went with competitor");

  // It stays put after a reload.
  await page.reload();
  await expect(column(page, "Lost").locator(".lead-card")).toHaveCount(1);
});

test("on a phone, Move to works and Lost still asks for a reason", async ({ page }) => {
  await logIn(page, SALES.email, SALES.password, salesSecret);
  await page.goto("/leads");

  await card(page).getByLabel("Move Hana Home to").selectOption({ label: "Site measure booked" });
  await expect(column(page, "Site measure booked").locator(".lead-card")).toHaveCount(1);
  await expect.poll(stageKey).toBe("SITE_MEASURE_BOOKED");

  await card(page).getByLabel("Move Hana Home to").selectOption({ label: "Lost" });
  const dialog = page.getByRole("dialog", { name: "Why was this lead lost?" });
  await expect(dialog.getByRole("button", { name: "Mark as lost" })).toBeDisabled();
  await dialog.getByLabel("Lost reason").selectOption({ label: "Price" });
  await dialog.getByRole("button", { name: "Mark as lost" }).click();
  await expect.poll(stageKey).toBe("LOST");
});
