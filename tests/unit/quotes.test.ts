import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { importQuote, type QuoteImport } from "@/modules/quotes/import";
import { quotesForCompany } from "@/modules/quotes/service";
import { readPdf } from "@/modules/files/service";
import { fileStorage } from "@/modules/files/storage";
import { createTestUser, resetDatabase } from "../helpers/db";
import { PDF_SAMPLE, PNG_1X1 } from "../helpers/photos";

const opt = (list: string, key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);

let director: User, sam: User, sue: User, pm: User;
let apexId: string;
let samLeadId: string;

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: pw }));
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam", role: "SALES", password: pw }));
  ({ user: sue } = await createTestUser(db, { email: "sue@x.au", name: "Sue", role: "SALES", password: pw }));
  ({ user: pm } = await createTestUser(db, { email: "p@x.au", name: "Pat", role: "PROJECT_MANAGER", password: pw }));
  ({ id: apexId } = await db.company.create({ data: { name: "Apex Builders", typeId: await opt("company_type", "BUILDER") } }));
  const contact = await db.contact.create({ data: { firstName: "Ben", lastName: "Build", phone: "0400", companyId: apexId } });
  ({ id: samLeadId } = await db.lead.create({
    data: {
      contactId: contact.id,
      companyId: apexId,
      sourceId: await opt("lead_source", "BUILDER"),
      stageId: await opt("lead_stage", "QUOTING"),
      ownerId: sam.id,
    },
  }));
});
afterAll(() => db.$disconnect());

const base = (): QuoteImport => ({
  number: "q-2027-0001",
  companyId: apexId,
  valueCents: 4_850_000,
  statusKey: "SENT",
  sentDate: new Date("2027-01-10T00:00:00Z"),
});

describe("logging a quote", () => {
  it("saves under the builder with its number, value, sent date and PDF", async () => {
    const quote = await importQuote(sam, {
      ...base(),
      leadId: samLeadId,
      v6Reference: "JOB-8812",
      pdf: { bytes: PDF_SAMPLE, fileName: "Q-2027-0001.pdf" },
    });
    expect(quote).toMatchObject({ number: "Q-2027-0001", revision: "A", valueCents: 4_850_000, ownerId: sam.id, importSource: "MANUAL" });
    const [listed] = await quotesForCompany(sam, apexId);
    expect(listed.id).toBe(quote.id);
    expect(listed.status.label).toBe("Sent");
    expect(listed.documents).toHaveLength(1);
    expect(Buffer.from(await fileStorage().get(listed.documents[0].storageKey))).toEqual(PDF_SAMPLE);
  });

  it("checks the required fields", async () => {
    await expect(importQuote(sam, { ...base(), number: " " })).rejects.toThrow(/quote number/);
    await expect(importQuote(sam, { ...base(), revision: "1" })).rejects.toThrow(/revision/);
    await expect(importQuote(sam, { ...base(), companyId: "" })).rejects.toThrow(/builder or client/);
    await expect(importQuote(sam, { ...base(), valueCents: 0 })).rejects.toThrow(/value/);
    await expect(importQuote(sam, { ...base(), statusKey: "MAYBE" })).rejects.toThrow(/status/);
    await expect(importQuote(sam, { ...base(), sentDate: new Date("nope") })).rejects.toThrow(/sent/);
    await expect(
      importQuote(sam, { ...base(), validUntil: new Date("2027-01-01T00:00:00Z") }),
    ).rejects.toThrow(/validity/);
    expect(await db.quote.count()).toBe(0);
  });

  it("will not log the same number and revision twice", async () => {
    await importQuote(sam, base());
    await expect(importQuote(sam, base())).rejects.toThrow(/Q-2027-0001 Rev A is already logged/);
  });

  it("only links leads the person works on", async () => {
    await expect(importQuote(sue, { ...base(), leadId: samLeadId })).rejects.toThrow(/not yours/);
  });

  it("sales see their own quotes; the director sees all; other roles cannot log", async () => {
    await importQuote(sam, base());
    await importQuote(sue, { ...base(), number: "Q-2027-0002" });
    expect(await quotesForCompany(sam, apexId)).toHaveLength(1);
    expect(await quotesForCompany(director, apexId)).toHaveLength(2);
    await expect(importQuote(pm, { ...base(), number: "Q-2027-0003" })).rejects.toThrow(/cannot log quotes/);
  });

  it("accepts PDFs only", async () => {
    const pdf = await readPdf(new File([new Uint8Array(PDF_SAMPLE)], "q.pdf", { type: "application/pdf" }));
    expect(pdf?.type).toBe("application/pdf");
    expect(await readPdf(new File([], "empty.pdf"))).toBeNull();
    await expect(readPdf(new File([new Uint8Array(PNG_1X1)], "q.pdf", { type: "application/pdf" }))).rejects.toThrow(/not a PDF/);
  });
});
