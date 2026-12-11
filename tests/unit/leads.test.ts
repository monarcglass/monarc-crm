import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { addLead, LeadsError, moveLead, pipeline } from "@/modules/leads/service";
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

describe("moving leads", () => {
  const stage = (key: string) =>
    db.listOption.findUniqueOrThrow({ where: { list_key: { list: "lead_stage", key } } }).then((o) => o.id);
  const reason = (key: string) =>
    db.listOption.findUniqueOrThrow({ where: { list_key: { list: "lost_reason", key } } }).then((o) => o.id);

  it("moves a lead to another stage", async () => {
    const lead = await addLead(sam, { contactId, sourceId: await source("ARCHITECT") });
    const moved = await moveLead(sam, lead.id, await stage("QUOTING"));
    expect(moved.stageId).toBe(await stage("QUOTING"));
  });

  it("will not mark a lead Lost without a lost reason", async () => {
    const lead = await addLead(sam, { contactId, sourceId: await source("ARCHITECT") });
    await expect(moveLead(sam, lead.id, await stage("LOST"))).rejects.toThrow(/why the lead was lost/);
    await expect(moveLead(sam, lead.id, await stage("LOST"), await stage("WON"))).rejects.toThrow(/why the lead was lost/);
    const unchanged = await db.lead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(unchanged.stageId).toBe(await stage("NEW_ENQUIRY"));
  });

  it("saves the lost reason, and clears it if the lead is revived", async () => {
    const lead = await addLead(sam, { contactId, sourceId: await source("ARCHITECT") });
    const lost = await moveLead(sam, lead.id, await stage("LOST"), await reason("PRICE"));
    expect(lost.lostReasonId).toBe(await reason("PRICE"));
    const revived = await moveLead(sam, lead.id, await stage("FOLLOW_UP"), await reason("PRICE"));
    expect(revived.lostReasonId).toBeNull();
  });

  it("sales can only move their own leads; the director can move any", async () => {
    const lead = await addLead(sam, { contactId, sourceId: await source("ARCHITECT") });
    await expect(moveLead(sue, lead.id, await stage("QUOTING"))).rejects.toThrow(/not yours/);
    await expect(moveLead(installer, lead.id, await stage("QUOTING"))).rejects.toThrow(/not yours/);
    await moveLead(director, lead.id, await stage("QUOTING"));
  });
});
