import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { addLead, LeadsError, pipeline } from "@/modules/leads/service";
import { createTestUser, resetDatabase } from "../helpers/db";

const source = (key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list: "lead_source", key } } }).then((o) => o.id);

let director: User, sam: User, sue: User, installer: User;
let contactId: string;

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: pw }));
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam", role: "SALES", password: pw }));
  ({ user: sue } = await createTestUser(db, { email: "sue@x.au", name: "Sue", role: "SALES", password: pw }));
  ({ user: installer } = await createTestUser(db, { email: "i@x.au", name: "Ivan", role: "INSTALLER", password: pw }));
  const type = await db.listOption.findUniqueOrThrow({ where: { list_key: { list: "company_type", key: "ARCHITECT" } } });
  const studio = await db.company.create({ data: { name: "Studio Arc", typeId: type.id } });
  ({ id: contactId } = await db.contact.create({
    data: { firstName: "Ann", lastName: "Arch", email: "ann@studio.au", companyId: studio.id },
  }));
});
afterAll(() => db.$disconnect());

describe("logging an enquiry", () => {
  it("a lead with source Architect appears in the New enquiry column", async () => {
    await addLead(sam, { contactId, sourceId: await source("ARCHITECT"), estimatedValueCents: 4_500_000 });
    const board = await pipeline(sam);
    expect(board.map((c) => c.stage.label)).toEqual([
      "New enquiry", "Site measure booked", "Quoting", "Quote sent", "Follow-up", "Won", "Lost",
    ]);
    const [newEnquiry, ...rest] = board;
    expect(newEnquiry.leads).toHaveLength(1);
    expect(newEnquiry.leads[0].source.label).toBe("Architect");
    expect(newEnquiry.totalCents).toBe(4_500_000);
    expect(rest.every((c) => c.leads.length === 0)).toBe(true);
  });

  it("the lead is owned by sales who logged it and keeps the contact's company", async () => {
    const lead = await addLead(sam, { contactId, sourceId: await source("REFERRAL") });
    expect(lead.ownerId).toBe(sam.id);
    const company = await db.company.findFirstOrThrow({ where: { name: "Studio Arc" } });
    expect(lead.companyId).toBe(company.id);
  });

  it("requires a contact and a source", async () => {
    await expect(addLead(sam, { contactId: "", sourceId: await source("WEBSITE") })).rejects.toThrow(/contact/);
    await expect(addLead(sam, { contactId, sourceId: "" })).rejects.toThrow(/came from/);
  });

  it("sales see only their own leads; the director sees all", async () => {
    await addLead(sam, { contactId, sourceId: await source("ARCHITECT") });
    await addLead(sue, { contactId, sourceId: await source("SHOWROOM") });
    const count = async (u: User) => (await pipeline(u)).reduce((n, c) => n + c.leads.length, 0);
    expect(await count(sam)).toBe(1);
    expect(await count(sue)).toBe(1);
    expect(await count(director)).toBe(2);
  });

  it("only the director can give a lead to someone else", async () => {
    const lead = await addLead(director, { contactId, sourceId: await source("BUILDER"), ownerId: sue.id });
    expect(lead.ownerId).toBe(sue.id);
    await expect(addLead(sam, { contactId, sourceId: await source("BUILDER"), ownerId: sue.id })).rejects.toThrow(/for yourself/);
    await expect(addLead(director, { contactId, sourceId: await source("BUILDER"), ownerId: installer.id })).rejects.toThrow(/cannot take leads/);
  });

  it("roles without lead access cannot log enquiries", async () => {
    await expect(addLead(installer, { contactId, sourceId: await source("WEBSITE") })).rejects.toThrow(LeadsError);
  });
});
