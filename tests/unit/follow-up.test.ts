import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { followUpDays, followUpsDue, markFollowedUp, setFollowUpDays } from "@/modules/quotes/follow-up";
import { dateOnly } from "@/lib/format";
import { createTestUser, resetDatabase } from "../helpers/db";

const opt = (list: string, key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);

const TODAY = dateOnly("2027-02-10");
const daysAgo = (n: number) => new Date(TODAY.getTime() - n * 86_400_000);

let director: User, sam: User, sue: User;
let apexId: string;

async function quote(owner: User, number: string, sentDaysAgo: number, status = "SENT", revision = "A") {
  return db.quote.create({
    data: {
      number, revision, companyId: apexId, valueCents: 1_000_000, ownerId: owner.id,
      statusId: await opt("quote_status", status), sentDate: daysAgo(sentDaysAgo),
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

const due = async (u: User) => (await followUpsDue(u, TODAY)).map((q) => q.number);

describe("follow-up reminders", () => {
  it("a quote sent 7 days ago with no answer shows for its owner", async () => {
    await quote(sam, "Q-7", 7);
    expect(await due(sam)).toEqual(["Q-7"]);
    expect((await followUpsDue(sam, TODAY))[0].waitingDays).toBe(7);
  });

  it("only for the owner", async () => {
    await quote(sam, "Q-7", 7);
    expect(await due(sue)).toEqual([]);
    expect(await due(director)).toEqual([]);
  });

  it("not before 7 days, nor once answered, nor for drafts", async () => {
    await quote(sam, "Q-6", 6);
    await quote(sam, "Q-ACC", 30, "ACCEPTED");
    await quote(sam, "Q-DEC", 30, "DECLINED");
    await quote(sam, "Q-DRAFT", 30, "DRAFT");
    await quote(sam, "Q-FU", 9, "FOLLOW_UP");
    expect(await due(sam)).toEqual(["Q-FU"]);
  });

  it("only the latest revision counts; a new revision restarts the clock", async () => {
    await quote(sam, "Q-1", 20, "SENT", "A");
    await quote(sam, "Q-1", 2, "SENT", "B");
    expect(await due(sam)).toEqual([]);
  });

  it("marking followed up sets Follow-up and brings it back after another 7 days", async () => {
    const q = await quote(sam, "Q-7", 7);
    await markFollowedUp(sam, q.id, TODAY);
    const updated = await db.quote.findUniqueOrThrow({ where: { id: q.id }, include: { status: true } });
    expect(updated.status.key).toBe("FOLLOW_UP");
    expect(await due(sam)).toEqual([]);
    const later = (await followUpsDue(sam, new Date(TODAY.getTime() + 7 * 86_400_000)))[0];
    expect(later.number).toBe("Q-7");
    expect(later.sinceFollowUp).toBe(true);
  });

  it("only the owner (or director) can mark it, and only while unanswered", async () => {
    const q = await quote(sam, "Q-7", 7);
    await expect(markFollowedUp(sue, q.id, TODAY)).rejects.toThrow(/not yours/);
    const acc = await quote(sam, "Q-ACC", 9, "ACCEPTED");
    await expect(markFollowedUp(sam, acc.id, TODAY)).rejects.toThrow(/already has an answer/);
  });

  it("uses the director's follow-up period", async () => {
    await quote(sam, "Q-7", 7);
    expect(await followUpDays()).toBe(7);
    await setFollowUpDays(director, 10);
    expect(await due(sam)).toEqual([]);
    await expect(setFollowUpDays(sam, 3)).rejects.toThrow(/cannot change settings/);
    await expect(setFollowUpDays(director, 0)).rejects.toThrow(/1 to 90/);
  });
});
