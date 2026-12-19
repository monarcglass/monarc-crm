import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { acceptQuoteAndCreateJob, ConvertError, declineQuote } from "@/modules/jobs/convert";
import { canSeeJob, contactsOnJob, getJobFor } from "@/modules/jobs/service";
import { contactHistory } from "@/modules/contacts/history";
import { checkFormat, nextNumber, setJobNumberFormat } from "@/modules/jobs/numbering";
import { dateOnly, todayInSydney } from "@/lib/format";
import { createTestUser, resetDatabase } from "../helpers/db";

const opt = (list: string, key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);

const TODAY = dateOnly(todayInSydney());
const YEAR = TODAY.getUTCFullYear();

let director: User, sam: User, sue: User, pat: User, pip: User;
let apexId: string, leadId: string;

async function quote(owner: User, number: string, revision = "A", status = "SENT", dollars = 48_500) {
  return db.quote.create({
    data: {
      number, revision, companyId: apexId, leadId, valueCents: dollars * 100, ownerId: owner.id,
      statusId: await opt("quote_status", status), sentDate: dateOnly("2027-01-10"),
    },
  });
}
const deposit = (pm: User = pat) => ({ depositCents: 1_455_000, depositReceivedOn: TODAY, projectManagerId: pm.id });

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: pw }));
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam", role: "SALES", password: pw }));
  ({ user: sue } = await createTestUser(db, { email: "sue@x.au", name: "Sue", role: "SALES", password: pw }));
  ({ user: pat } = await createTestUser(db, { email: "pat@x.au", name: "Pat", role: "PROJECT_MANAGER", password: pw }));
  ({ user: pip } = await createTestUser(db, { email: "pip@x.au", name: "Pip", role: "PROJECT_MANAGER", password: pw }));
  ({ id: apexId } = await db.company.create({ data: { name: "Apex Builders", typeId: await opt("company_type", "BUILDER") } }));
  const c = await db.contact.create({ data: { firstName: "Ben", lastName: "Build", phone: "0400", companyId: apexId } });
  ({ id: leadId } = await db.lead.create({
    data: { contactId: c.id, companyId: apexId, sourceId: await opt("lead_source", "BUILDER"), stageId: await opt("lead_stage", "QUOTE_SENT"), ownerId: sam.id },
  }));
});
afterAll(() => db.$disconnect());

describe("converting an accepted quote into a job", () => {
  it("marks it Accepted and creates a job with the builder and the quote's number, value and PDF", async () => {
    const q = await quote(sam, "Q-2027-0001");
    await db.document.create({
      data: { storageKey: "test-q.pdf", fileName: "q.pdf", contentType: "application/pdf", sizeBytes: 10, uploadedById: sam.id, quoteId: q.id },
    });
    const job = await acceptQuoteAndCreateJob(sam, q.id, deposit(), TODAY);

    expect(job.number).toBe(`J-${YEAR}-0001`);
    expect(job).toMatchObject({ companyId: apexId, quoteId: q.id, contractValueCents: 4_850_000, projectManagerId: pat.id, depositCents: 1_455_000 });
    const full = await getJobFor(director, job.id);
    expect(full!.stage.label).toBe("Deposit received");
    expect(full!.quote.number).toBe("Q-2027-0001");
    expect(full!.quote.documents[0].fileName).toBe("q.pdf");
    const after = await db.quote.findUniqueOrThrow({ where: { id: q.id }, include: { status: true } });
    expect(after.status.key).toBe("ACCEPTED");
    const lead = await db.lead.findUniqueOrThrow({ where: { id: leadId }, include: { stage: true } });
    expect(lead.stage.key).toBe("WON");
  });

  it("puts the enquiry's contact on the job, so the job shows in their history", async () => {
    const job = await acceptQuoteAndCreateJob(sam, (await quote(sam, "Q-1")).id, deposit(), TODAY);
    const people = await contactsOnJob(job.id);
    expect(people.map((c) => `${c.firstName} ${c.lastName}`)).toEqual(["Ben Build"]);
    expect((await contactHistory(sam, people[0].id)).map((h) => h.title)).toEqual([`Job ${job.number}`]);
  });

  it("a quote with no enquiry behind it makes a job with no one on it yet", async () => {
    const q = await quote(sam, "Q-1");
    await db.quote.update({ where: { id: q.id }, data: { leadId: null } });
    const job = await acceptQuoteAndCreateJob(sam, q.id, deposit(), TODAY);
    expect(await contactsOnJob(job.id)).toEqual([]);
  });

  it("numbers jobs in order", async () => {
    const a = await acceptQuoteAndCreateJob(sam, (await quote(sam, "Q-1")).id, deposit(), TODAY);
    const b = await acceptQuoteAndCreateJob(sam, (await quote(sam, "Q-2")).id, deposit(), TODAY);
    expect([a.number, b.number]).toEqual([`J-${YEAR}-0001`, `J-${YEAR}-0002`]);
  });

  it("uses only the latest revision, once", async () => {
    const a = await quote(sam, "Q-1", "A");
    const b = await quote(sam, "Q-1", "B", "SENT", 46_200);
    await expect(acceptQuoteAndCreateJob(sam, a.id, deposit(), TODAY)).rejects.toThrow(/superseded by Rev B/);
    const job = await acceptQuoteAndCreateJob(sam, b.id, deposit(), TODAY);
    expect(job.contractValueCents).toBe(4_620_000);
    await expect(acceptQuoteAndCreateJob(sam, b.id, deposit(), TODAY)).rejects.toThrow(/already job/);
  });

  it("two accepts of the same quote at once make one job; the other is told it is already a job", async () => {
    const q = await quote(sam, "Q-1");
    const results = await Promise.allSettled([
      acceptQuoteAndCreateJob(sam, q.id, deposit(), TODAY),
      acceptQuoteAndCreateJob(sam, q.id, deposit(), TODAY),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const lost = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason).toBeInstanceOf(ConvertError);
    expect(lost.reason.message).toMatch(/already job/);
    expect(await db.job.count()).toBe(1);
    expect(await db.invoice.count()).toBe(1);
  });

  it("checks the deposit, its date and the project manager, and changes nothing on error", async () => {
    const q = await quote(sam, "Q-1");
    await expect(acceptQuoteAndCreateJob(sam, q.id, { ...deposit(), depositCents: 0 }, TODAY)).rejects.toThrow(/deposit/);
    await expect(acceptQuoteAndCreateJob(sam, q.id, { ...deposit(), depositCents: 6_000_000 }, TODAY)).rejects.toThrow(/more than the quote/);
    await expect(
      acceptQuoteAndCreateJob(sam, q.id, { ...deposit(), depositReceivedOn: new Date(TODAY.getTime() + 86_400_000) }, TODAY),
    ).rejects.toThrow(/future/);
    await expect(acceptQuoteAndCreateJob(sam, q.id, deposit(sue), TODAY)).rejects.toThrow(/project manager/);
    expect(await db.job.count()).toBe(0);
    const unchanged = await db.quote.findUniqueOrThrow({ where: { id: q.id }, include: { status: true } });
    expect(unchanged.status.key).toBe("SENT");
  });

  it("only the quote's owner or the director can convert it", async () => {
    const q = await quote(sam, "Q-1");
    await expect(acceptQuoteAndCreateJob(sue, q.id, deposit(), TODAY)).rejects.toThrow(/not yours/);
    await expect(acceptQuoteAndCreateJob(pat, q.id, deposit(), TODAY)).rejects.toThrow(/not yours/);
    await acceptQuoteAndCreateJob(director, q.id, deposit(), TODAY);
  });

  it("project managers see only their own jobs; sales see all, read-only", async () => {
    const job = await acceptQuoteAndCreateJob(sam, (await quote(sam, "Q-1")).id, deposit(pat), TODAY);
    expect(canSeeJob(pat, job)).toBe(true);
    expect(canSeeJob(pip, job)).toBe(false);
    expect(canSeeJob(sue, job)).toBe(true);
  });
});

describe("declining a quote", () => {
  it("marks the latest revision Declined, but not one already a job", async () => {
    const q = await quote(sam, "Q-1");
    await declineQuote(sam, q.id);
    expect((await db.quote.findUniqueOrThrow({ where: { id: q.id }, include: { status: true } })).status.key).toBe("DECLINED");
    await expect(acceptQuoteAndCreateJob(sam, q.id, deposit(), TODAY)).rejects.toThrow(/declined/);
    const q2 = await quote(sam, "Q-2");
    await acceptQuoteAndCreateJob(sam, q2.id, deposit(), TODAY);
    await expect(declineQuote(sam, q2.id)).rejects.toThrow(/already job/);
  });
});

describe("job numbers", () => {
  it("follow the format in settings", async () => {
    expect(nextNumber("J-{YYYY}-{NNNN}", 2027, [])).toBe("J-2027-0001");
    expect(nextNumber("J-{YYYY}-{NNNN}", 2027, ["J-2027-0009", "J-2026-0044"])).toBe("J-2027-0010");
    expect(nextNumber("MON{NNN}", 2027, ["MON041"])).toBe("MON042");
    expect(() => checkFormat("J-{YYYY}")).toThrow(/running number/);
    expect(() => checkFormat("J-{MM}-{NNNN}")).toThrow(/Only/);
    await setJobNumberFormat(director, "mon-{yyyy}/{nnn}");
    const job = await acceptQuoteAndCreateJob(sam, (await quote(sam, "Q-1")).id, deposit(), TODAY);
    expect(job.number).toBe(`MON-${YEAR}/001`);
    await expect(setJobNumberFormat(sam, "X{NN}")).rejects.toThrow(/cannot change settings/);
  });
});
