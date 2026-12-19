import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addCompany, addContact, ContactsError } from "@/modules/contacts/service";
import { contactHistory } from "@/modules/contacts/history";
import { contactsOnJob, JobError, linkContactToJob, unlinkContactFromJob } from "@/modules/jobs/service";
import { isValidAbn } from "@/modules/contacts/validation";
import { can } from "@/modules/auth/permissions";
import { createTestJob, resetDatabase } from "../helpers/db";

const sales = { role: "SALES" as const };
const installer = { role: "INSTALLER" as const };
const typeId = (key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list: "company_type", key } } }).then((o) => o.id);

beforeEach(() => resetDatabase(db));
afterAll(() => db.$disconnect());

describe("companies", () => {
  it("sales adds a company with just a name and type", async () => {
    const company = await addCompany(sales, { name: "  Apex Builders ", typeId: await typeId("BUILDER") });
    expect(company.name).toBe("Apex Builders");
    expect(company.abn).toBeNull();
  });

  it("requires a name and a type", async () => {
    await expect(addCompany(sales, { name: "", typeId: await typeId("BUILDER") })).rejects.toThrow(/name/);
    await expect(addCompany(sales, { name: "Apex", typeId: "" })).rejects.toThrow(/type/);
  });

  it("checks and formats the ABN", async () => {
    expect(isValidAbn("51 824 753 556")).toBe(true);
    expect(isValidAbn("51 824 753 557")).toBe(false);
    const company = await addCompany(sales, { name: "Apex", typeId: await typeId("BUILDER"), abn: "51824753556" });
    expect(company.abn).toBe("51 824 753 556");
    await expect(addCompany(sales, { name: "Bad", typeId: await typeId("BUILDER"), abn: "123" })).rejects.toThrow(/ABN/);
  });

  it("roles without contacts.manage cannot add companies or contacts", async () => {
    expect(can("SALES", "contacts.manage")).toBe(true);
    expect(can("DIRECTOR", "contacts.manage")).toBe(true);
    expect(can("INSTALLER", "contacts.view")).toBe(false);
    await expect(addCompany(installer, { name: "X", typeId: await typeId("BUILDER") })).rejects.toThrow(ContactsError);
    await expect(addContact(installer, { firstName: "A", lastName: "B", phone: "0400 000 000" })).rejects.toThrow(ContactsError);
  });
});

describe("contacts", () => {
  it("needs first name, last name and a phone or email", async () => {
    await expect(addContact(sales, { firstName: "Ann", lastName: "" , phone: "1" })).rejects.toThrow(/name/);
    await expect(addContact(sales, { firstName: "Ann", lastName: "Arch" })).rejects.toThrow(/phone number or an email/);
    const byPhone = await addContact(sales, { firstName: "Ann", lastName: "Arch", phone: "0400 111 222" });
    const byEmail = await addContact(sales, { firstName: "Ben", lastName: "Arch", email: "Ben@Studio.com.au" });
    expect(byPhone.companyId).toBeNull();
    expect(byEmail.email).toBe("ben@studio.com.au");
  });

  it("links to a company", async () => {
    const studio = await addCompany(sales, { name: "Studio Arc", typeId: await typeId("ARCHITECT") });
    const ann = await addContact(sales, { firstName: "Ann", lastName: "Arch", phone: "0400", companyId: studio.id });
    expect(ann.companyId).toBe(studio.id);
  });

  it("an architect linked to two companies' jobs shows both in their history", async () => {
    const studio = await addCompany(sales, { name: "Studio Arc", typeId: await typeId("ARCHITECT") });
    const apex = await addCompany(sales, { name: "Apex Builders", typeId: await typeId("BUILDER") });
    const coastal = await addCompany(sales, { name: "Coastal Homes", typeId: await typeId("BUILDER") });
    const ann = await addContact(sales, { firstName: "Ann", lastName: "Arch", email: "ann@studio.au", companyId: studio.id });
    const job1 = await createTestJob(db, { number: "J-2027-0001", companyId: apex.id });
    const job2 = await createTestJob(db, { number: "J-2027-0002", companyId: coastal.id });
    const director = { id: "director-1", role: "DIRECTOR" as const };
    await linkContactToJob(director, job1.id, ann.id);
    await linkContactToJob(director, job2.id, ann.id);
    await linkContactToJob(director, job2.id, ann.id); // linking twice does not duplicate

    const history = await contactHistory({ ...sales, id: "sales-1" }, ann.id);
    expect(history).toHaveLength(2);
    expect(history.map((h) => h.companyName).sort()).toEqual(["Apex Builders", "Coastal Homes"]);
    expect(history.map((h) => h.title).sort()).toEqual(["Job J-2027-0001", "Job J-2027-0002"]);

    // A project manager only sees the jobs they manage (both test jobs share one PM).
    const pm = await db.user.findFirstOrThrow({ where: { role: "PROJECT_MANAGER" } });
    expect(await contactHistory(pm, ann.id)).toHaveLength(2);
    expect(await contactHistory({ id: "another-pm", role: "PROJECT_MANAGER" }, ann.id)).toEqual([]);
    expect(await contactHistory({ id: "x", role: "INSTALLER" }, ann.id)).toEqual([]);
  });

  it("only the job's project manager or the director changes the people on a job", async () => {
    const apex = await addCompany(sales, { name: "Apex Builders", typeId: await typeId("BUILDER") });
    const ann = await addContact(sales, { firstName: "Ann", lastName: "Arch", phone: "0400 111 222" });
    const sid = await addContact(sales, { firstName: "Sid", lastName: "Super", phone: "0400 333 444" });
    const job = await createTestJob(db, { number: "J-2027-0001", companyId: apex.id });
    const pm = await db.user.findFirstOrThrow({ where: { role: "PROJECT_MANAGER" } });
    const director = { id: "director-1", role: "DIRECTOR" as const };

    for (const other of [
      { id: "another-pm", role: "PROJECT_MANAGER" as const },
      { id: "sales-1", role: "SALES" as const },
      { id: "accounts-1", role: "ACCOUNTS" as const },
      { id: "x", role: "INSTALLER" as const },
    ]) {
      await expect(linkContactToJob(other, job.id, ann.id)).rejects.toThrow(JobError);
    }
    expect(await contactsOnJob(job.id)).toEqual([]);

    await linkContactToJob(pm, job.id, ann.id);
    await linkContactToJob(director, job.id, sid.id);
    await linkContactToJob(pm, job.id, ann.id); // twice: still one link
    expect((await contactsOnJob(job.id)).map((c) => c.firstName)).toEqual(["Ann", "Sid"]);
    expect(await contactHistory(pm, ann.id)).toHaveLength(1);

    await expect(linkContactToJob(pm, job.id, "")).rejects.toThrow(/Choose a contact/);
    await expect(linkContactToJob(pm, job.id, "no-such-contact")).rejects.toThrow(/Choose a contact/);
    await expect(linkContactToJob(pm, "no-such-job", ann.id)).rejects.toThrow(JobError);

    await expect(unlinkContactFromJob({ id: "sales-1", role: "SALES" }, job.id, ann.id)).rejects.toThrow(JobError);
    await unlinkContactFromJob(pm, job.id, ann.id);
    await unlinkContactFromJob(pm, job.id, ann.id); // already gone: no error
    expect((await contactsOnJob(job.id)).map((c) => c.firstName)).toEqual(["Sid"]);
    expect(await contactHistory(pm, ann.id)).toEqual([]);
    expect(await db.contact.count()).toBe(2); // removing from a job keeps the contact
  });
});
