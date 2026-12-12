import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { companyQuotesByStatus, totalsOf } from "@/modules/quotes/service";
import { createTestUser, resetDatabase } from "../helpers/db";

const opt = (list: string, key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);

let sam: User, sue: User, director: User;
let apexId: string;

async function quote(owner: User, number: string, revision: string, dollars: number, status: string) {
  await db.quote.create({
    data: {
      number, revision, companyId: apexId, valueCents: dollars * 100, ownerId: owner.id,
      statusId: await opt("quote_status", status), sentDate: new Date("2027-01-10T00:00:00Z"),
    },
  });
}

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: pw }));
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam", role: "SALES", password: pw }));
  ({ user: sue } = await createTestUser(db, { email: "sue@x.au", name: "Sue", role: "SALES", password: pw }));
  ({ id: apexId } = await db.company.create({ data: { name: "Apex", typeId: await opt("company_type", "BUILDER") } }));
});
afterAll(() => db.$disconnect());

describe("a builder's quotes", () => {
  it("are listed by status with totals quoted, won and lost and the win rate", async () => {
    await quote(sam, "Q-1", "A", 50_000, "SENT"); // superseded by Rev B
    await quote(sam, "Q-1", "B", 40_000, "ACCEPTED");
    await quote(sam, "Q-2", "A", 20_000, "ACCEPTED");
    await quote(sam, "Q-3", "A", 60_000, "DECLINED");
    await quote(sam, "Q-4", "A", 10_000, "SENT");
    await quote(sam, "Q-5", "A", 5_000, "DRAFT");

    const { groups, totals } = await companyQuotesByStatus(sam, apexId);
    expect(groups.map((g) => [g.status.label, g.rows.map((q) => `${q.number}${q.revision}`)])).toEqual([
      ["Draft", ["Q-5A"]],
      ["Sent", ["Q-4A"]],
      ["Accepted", ["Q-1B", "Q-1A", "Q-2A"]],
      ["Declined", ["Q-3A"]],
    ]);
    expect(totals.quoted).toEqual({ count: 5, cents: 13_500_000 });
    expect(totals.won).toEqual({ count: 2, cents: 6_000_000 });
    expect(totals.lost).toEqual({ count: 1, cents: 6_000_000 });
    expect(totals.open).toEqual({ count: 2, cents: 1_500_000 });
    expect(totals.winRateByCount).toBeCloseTo(2 / 3);
    expect(totals.winRateByValue).toBeCloseTo(0.5);
    expect(groups.find((g) => g.status.key === "ACCEPTED")!.totals.quoted.cents).toBe(6_000_000);
  });

  it("have no win rate until a quote is won or lost", () => {
    const t = totalsOf([{ isLatest: true, valueCents: 100, status: { key: "SENT" } }]);
    expect(t.winRateByCount).toBeNull();
    expect(t.winRateByValue).toBeNull();
  });

  it("count only what the person may see", async () => {
    await quote(sam, "Q-1", "A", 10_000, "ACCEPTED");
    await quote(sue, "Q-2", "A", 30_000, "DECLINED");
    expect((await companyQuotesByStatus(sam, apexId)).totals.winRateByCount).toBe(1);
    expect((await companyQuotesByStatus(director, apexId)).totals.winRateByCount).toBe(0.5);
  });
});
