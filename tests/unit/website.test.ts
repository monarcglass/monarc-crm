import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { receiveWebsiteEnquiry, setWebsiteLeadOwner, websiteLeadOwner } from "@/modules/website/service";
import { submitEnquiryAction } from "@/modules/website/actions";
import { createTestUser, resetDatabase } from "../helpers/db";

let director: User, sam: User, installer: User;

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: pw }));
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam", role: "SALES", password: pw }));
  ({ user: installer } = await createTestUser(db, { email: "i@x.au", name: "Ivan", role: "INSTALLER", password: pw }));
});
afterAll(() => db.$disconnect());

const enquiry = {
  firstName: "Hana",
  lastName: "Home",
  email: "Hana@Example.com",
  phone: "0400 123 456",
  suburb: "Mosman",
  message: "Bifold doors to the deck.",
};

describe("website enquiries", () => {
  it("create a contact and a Website lead in New enquiry, within a minute", async () => {
    const before = Date.now();
    const lead = await receiveWebsiteEnquiry(enquiry);
    const full = await db.lead.findUniqueOrThrow({
      where: { id: lead.id },
      include: { source: true, stage: true, contact: true },
    });
    expect(full.source.key).toBe("WEBSITE");
    expect(full.stage.key).toBe("NEW_ENQUIRY");
    expect(full.contact).toMatchObject({ firstName: "Hana", lastName: "Home", email: "hana@example.com" });
    expect(full.notes).toContain("Suburb: Mosman");
    expect(full.notes).toContain("Bifold doors to the deck.");
    expect(full.createdAt.getTime() - before).toBeLessThan(60_000);
  });

  it("reuse the contact when the email matches", async () => {
    await receiveWebsiteEnquiry(enquiry);
    await receiveWebsiteEnquiry({ ...enquiry, email: "hana@example.com ", message: "Second enquiry" });
    expect(await db.contact.count()).toBe(1);
    expect(await db.lead.count()).toBe(2);
  });

  it("need a name and an email or phone", async () => {
    await expect(receiveWebsiteEnquiry({ ...enquiry, lastName: "" })).rejects.toThrow(/name/);
    await expect(receiveWebsiteEnquiry({ ...enquiry, email: "", phone: "" })).rejects.toThrow(/email or phone/);
    expect(await db.lead.count()).toBe(0);
  });

  it("go to the director until an owner is chosen, then to that owner", async () => {
    expect((await websiteLeadOwner()).id).toBe(director.id);
    await setWebsiteLeadOwner(director, sam.id);
    const lead = await receiveWebsiteEnquiry(enquiry);
    expect(lead.ownerId).toBe(sam.id);
  });

  it("only the director can choose the owner, and only someone who takes leads", async () => {
    await expect(setWebsiteLeadOwner(sam, sam.id)).rejects.toThrow(/cannot change settings/);
    await expect(setWebsiteLeadOwner(director, installer.id)).rejects.toThrow(/cannot take leads/);
  });

  it("drop spam that fills the hidden field", async () => {
    const form = new FormData();
    for (const [k, v] of Object.entries(enquiry)) form.set(k, v);
    form.set("company_website", "http://spam.example");
    expect(await submitEnquiryAction({}, form)).toEqual({ sent: true });
    expect(await db.lead.count()).toBe(0);
  });
});
