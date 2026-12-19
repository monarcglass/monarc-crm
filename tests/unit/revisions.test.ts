import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { importQuote, type QuoteImport } from "@/modules/quotes/import";
import { companyQuotesByStatus, quotesForCompany, revisionStart } from "@/modules/quotes/service";
import { compareRevisions, markLatest, nextRevision } from "@/modules/quotes/revisions";
import { fileStorage } from "@/modules/files/storage";
import { createTestUser, resetDatabase } from "../helpers/db";
import { PDF_SAMPLE } from "../helpers/photos";

const opt = (list: string, key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);

let director: User, sam: User, sue: User;
let apexId: string, coastalId: string;

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: pw }));
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam", role: "SALES", password: pw }));
  ({ user: sue } = await createTestUser(db, { email: "sue@x.au", name: "Sue", role: "SALES", password: pw }));
  const builder = await opt("company_type", "BUILDER");
  ({ id: apexId } = await db.company.create({ data: { name: "Apex Builders", typeId: builder } }));
  ({ id: coastalId } = await db.company.create({ data: { name: "Coastal Homes", typeId: builder } }));
});
afterAll(() => db.$disconnect());

const pdf = (text: string) => ({ bytes: Buffer.concat([PDF_SAMPLE, Buffer.from(text)]), fileName: `${text}.pdf` });
const revA = (): QuoteImport => ({
  number: "Q-2027-0001",
  companyId: apexId,
  valueCents: 4_850_000,
  statusKey: "SENT",
  sentDate: new Date("2027-01-10T00:00:00Z"),
  pdf: pdf("rev-a"),
});

describe("quote revisions", () => {
  it("Rev B saves; Rev A keeps its own value and PDF; totals count Rev B only", async () => {
    await importQuote(sam, revA());
    await importQuote(sam, { ...revA(), number: "Q-2027-0002", valueCents: 1_000_000 });
    const start = await revisionStart(sam, (await db.quote.findFirstOrThrow({ where: { revision: "A", number: "Q-2027-0001" } })).id);
    expect(start).toMatchObject({ number: "Q-2027-0001", revision: "B", previousRevision: "A", companyId: apexId });

    await importQuote(sam, {
      ...revA(),
      revision: start!.revision,
      valueCents: 4_620_000,
      sentDate: new Date("2027-01-20T00:00:00Z"),
      pdf: pdf("rev-b"),
    });

    const rows = await quotesForCompany(sam, apexId);
    const a = rows.find((q) => q.number === "Q-2027-0001" && q.revision === "A")!;
    const b = rows.find((q) => q.number === "Q-2027-0001" && q.revision === "B")!;
    expect(a.valueCents).toBe(4_850_000);
    expect(b.valueCents).toBe(4_620_000);
    expect([a.isLatest, b.isLatest]).toEqual([false, true]);
    expect(Buffer.from(await fileStorage().get(a.documents[0].storageKey)).toString()).toContain("rev-a");
    expect(Buffer.from(await fileStorage().get(b.documents[0].storageKey)).toString()).toContain("rev-b");
    // Listed by quote, newest revision first.
    expect(rows.map((q) => `${q.number} ${q.revision}`)).toEqual(["Q-2027-0001 B", "Q-2027-0001 A", "Q-2027-0002 A"]);

    expect((await companyQuotesByStatus(sam, apexId)).totals.quoted).toEqual({ count: 2, cents: 4_620_000 + 1_000_000 });
  });

  it("a revision must stay with the same builder and come after the latest", async () => {
    await importQuote(sam, revA());
    await importQuote(sam, { ...revA(), revision: "C" });
    await expect(importQuote(sam, { ...revA(), revision: "B" })).rejects.toThrow(/already at Rev C/);
    await expect(importQuote(sam, { ...revA(), revision: "D", companyId: coastalId })).rejects.toThrow(/same builder/);
    await expect(importQuote(sam, { ...revA(), revision: "C" })).rejects.toThrow(/already logged/);
  });

  it("only the quote's owner or the director can revise it", async () => {
    const a = await importQuote(sam, revA());
    expect(await revisionStart(sue, a.id)).toBeNull();
    await expect(importQuote(sue, { ...revA(), revision: "B" })).rejects.toThrow(/belongs to someone else/);
    expect(await revisionStart(director, a.id)).not.toBeNull();
    await importQuote(director, { ...revA(), revision: "B" });
  });
});

describe("revision letters", () => {
  it("count A, B ... Z, AA", () => {
    expect(nextRevision("A")).toBe("B");
    expect(nextRevision("Z")).toBe("AA");
    expect(nextRevision("AZ")).toBe("BA");
    expect(["B", "AA", "A", "Z"].sort(compareRevisions)).toEqual(["A", "B", "Z", "AA"]);
  });

  it("mark only the latest revision of each number", () => {
    const marked = markLatest([
      { number: "Q1", revision: "A" },
      { number: "Q1", revision: "AA" },
      { number: "Q1", revision: "Z" },
      { number: "Q2", revision: "A" },
    ]);
    expect(marked.map((q) => q.isLatest)).toEqual([false, true, false, true]);
  });
});
