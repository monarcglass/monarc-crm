// Step 12: a project manager adds variations to a job. An approved variation
// raises the job value; an unapproved one does not.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Job, User } from "@prisma/client";
import { db } from "@/lib/db";
import {
  addVariation, canManageVariations, jobValue, updateVariationStatus, variationCode, variationsForJob, VariationError,
} from "@/modules/variations/service";
import { dateOnly, todayInSydney } from "@/lib/format";
import { createTestJob, createTestUser, resetDatabase } from "../helpers/db";
import { PDF_SAMPLE } from "../helpers/photos";

const TODAY = dateOnly(todayInSydney());
let director: User, sam: User, pat: User, pip: User, acc: User, job: Job;

async function valueOf(jobId: string, actor: User = pat) {
  const j = await db.job.findUniqueOrThrow({ where: { id: jobId } });
  return jobValue(j.contractValueCents, (await variationsForJob(actor, jobId))!);
}

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: pat } = await createTestUser(db, { email: "pat@x.au", name: "Pat", role: "PROJECT_MANAGER", password: pw }));
  ({ user: pip } = await createTestUser(db, { email: "pip@x.au", name: "Pip", role: "PROJECT_MANAGER", password: pw }));
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: pw }));
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam", role: "SALES", password: pw }));
  ({ user: acc } = await createTestUser(db, { email: "acc@x.au", name: "Ali", role: "ACCOUNTS", password: pw }));
  const typeId = (await db.listOption.findUniqueOrThrow({ where: { list_key: { list: "company_type", key: "BUILDER" } } })).id;
  const apex = await db.company.create({ data: { name: "Apex Builders", typeId } });
  job = await createTestJob(db, { number: "J-2027-0001", companyId: apex.id }); // $10,000 contract, PM Pat
});
afterAll(() => db.$disconnect());

describe("done when: an approved $850 variation raises the job value by $850", () => {
  it("adds $850 to the job value once approved", async () => {
    const before = await valueOf(job.id);
    await addVariation(pat, job.id, { description: "Obscure glass to W04", valueCents: 85_000, statusKey: "APPROVED" }, TODAY);
    const after = await valueOf(job.id);
    expect(after.totalCents - before.totalCents).toBe(85_000);
    expect(after).toMatchObject({ contractCents: 1_000_000, approvedCents: 85_000, totalCents: 1_085_000 });
  });

  it("raises the value when a draft is later approved, and lowers it again if un-approved", async () => {
    const v = await addVariation(pat, job.id, { description: "Extra fixed pane", valueCents: 85_000, statusKey: "DRAFT" }, TODAY);
    await updateVariationStatus(pat, v.id, { statusKey: "APPROVED" }, TODAY);
    expect((await valueOf(job.id)).totalCents).toBe(1_085_000);
    expect((await db.variation.findUniqueOrThrow({ where: { id: v.id } })).approvedOn).toEqual(TODAY);
    await updateVariationStatus(pat, v.id, { statusKey: "DECLINED" }, TODAY);
    expect((await valueOf(job.id)).totalCents).toBe(1_000_000);
    expect((await db.variation.findUniqueOrThrow({ where: { id: v.id } })).approvedOn).toBeNull();
  });

  it("an approved credit lowers the job value", async () => {
    await addVariation(pat, job.id, { description: "Delete W09", valueCents: -20_000, statusKey: "APPROVED" }, TODAY);
    expect((await valueOf(job.id)).totalCents).toBe(980_000);
  });
});

describe("done when: an unapproved variation does not raise the job value", () => {
  it.each(["DRAFT", "SENT", "DECLINED"])("a %s $850 variation leaves the job value unchanged", async (statusKey) => {
    await addVariation(pat, job.id, { description: "Extra", valueCents: 85_000, statusKey }, TODAY);
    const value = await valueOf(job.id);
    expect(value.totalCents).toBe(1_000_000);
    expect(value.pendingCents).toBe(statusKey === "DECLINED" ? 0 : 85_000);
  });
});

describe("adding variations", () => {
  it("numbers them V01, V02… per job", async () => {
    await addVariation(pat, job.id, { description: "One", valueCents: 100, statusKey: "DRAFT" }, TODAY);
    await addVariation(pat, job.id, { description: "Two", valueCents: 200, statusKey: "DRAFT" }, TODAY);
    const list = (await variationsForJob(pat, job.id))!;
    expect(list.map((v) => variationCode(v.number))).toEqual(["V01", "V02"]);
  });

  it("needs a description and a non-zero value", async () => {
    await expect(addVariation(pat, job.id, { description: " ", valueCents: 85_000, statusKey: "DRAFT" }, TODAY)).rejects.toThrow(VariationError);
    await expect(addVariation(pat, job.id, { description: "x", valueCents: 0, statusKey: "DRAFT" }, TODAY)).rejects.toThrow(VariationError);
  });

  it("rejects an approval date in the future", async () => {
    const tomorrow = new Date(TODAY.getTime() + 86_400_000);
    await expect(
      addVariation(pat, job.id, { description: "x", valueCents: 100, statusKey: "APPROVED", approvedOn: tomorrow }, TODAY),
    ).rejects.toThrow(/future/);
  });

  it("stores the signed approval with the variation", async () => {
    const v = await addVariation(pat, job.id, {
      description: "x", valueCents: 85_000, statusKey: "APPROVED",
      file: { bytes: PDF_SAMPLE, fileName: "signed.pdf", contentType: "application/pdf", ext: "pdf" },
    }, TODAY);
    expect(await db.document.count({ where: { variationId: v.id } })).toBe(1);
  });
});

describe("who can manage variations", () => {
  it("the job's PM and the director can; another PM, sales and accounts cannot", async () => {
    expect(canManageVariations(pat, job)).toBe(true);
    expect(canManageVariations(director, job)).toBe(true);
    for (const u of [pip, sam, acc]) {
      expect(canManageVariations(u, job)).toBe(false);
      await expect(addVariation(u, job.id, { description: "x", valueCents: 100, statusKey: "DRAFT" }, TODAY)).rejects.toThrow(VariationError);
    }
  });

  it("sales and accounts can still see them; a PM not on the job cannot", async () => {
    await addVariation(pat, job.id, { description: "x", valueCents: 100, statusKey: "DRAFT" }, TODAY);
    expect(await variationsForJob(sam, job.id)).toHaveLength(1);
    expect(await variationsForJob(acc, job.id)).toHaveLength(1);
    expect(await variationsForJob(pip, job.id)).toBeNull();
  });
});
