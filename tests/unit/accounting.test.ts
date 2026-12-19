// Step 13: deposit invoices out to MYOB, payment status back.
// Done when: creating a job raises a deposit invoice in MYOB for the deposit,
// under the builder; once MYOB shows it paid, the job shows it Paid.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Company, User } from "@prisma/client";
import { db } from "@/lib/db";
import { acceptQuoteAndCreateJob } from "@/modules/jobs/convert";
import { checkPayment, sendInvoice, syncAccounting } from "@/modules/accounting/invoices";
import { myobRedirectUri, myobTokenStore, saveMyobOptions } from "@/modules/accounting/connection";
import { MyobAdapter } from "@/modules/accounting/myob";
import { dateOnly, todayInSydney } from "@/lib/format";
import { createTestUser, resetDatabase } from "../helpers/db";
import { startFakeMyob, type FakeMyob } from "../helpers/fake-myob";

const TODAY = dateOnly(todayInSydney());
let myob: FakeMyob, sam: User, pat: User, apex: Company;

const opt = (list: string, key: string) =>
  db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);

async function connect() {
  await myobTokenStore.set({ accessToken: myob.validToken, refreshToken: "refresh-0", expiresAt: Date.now() + 600_000 });
  await saveMyobOptions({ companyFileId: "cf-1", incomeAccount: "4-1000", gstCode: "GST" });
}

async function newJob(number = "Q-2027-0001") {
  const q = await db.quote.create({
    data: { number, companyId: apex.id, valueCents: 4_850_000, ownerId: sam.id, statusId: await opt("quote_status", "SENT"), sentDate: dateOnly("2027-01-10") },
  });
  return acceptQuoteAndCreateJob(sam, q.id, { depositCents: 1_455_000, depositReceivedOn: TODAY, projectManagerId: pat.id }, TODAY);
}
const depositOf = (jobId: string) => db.invoice.findFirstOrThrow({ where: { jobId, kind: "DEPOSIT" } });

beforeAll(async () => {
  myob = await startFakeMyob();
  process.env.MYOB_API_BASE = `${myob.url}/accountright`;
  process.env.MYOB_AUTH_BASE = `${myob.url}/oauth2`;
  process.env.MYOB_CLIENT_ID = "test-client-id";
  process.env.MYOB_CLIENT_SECRET = "test-client-secret";
  process.env.SESSION_SECRET ??= "test-session-secret-at-least-32-characters-long";
});
afterAll(async () => {
  await myob.close();
  await db.$disconnect();
});

beforeEach(async () => {
  await resetDatabase(db);
  myob.customers.length = 0;
  myob.invoices.clear();
  myob.requests.length = 0;
  myob.failInvoiceReads = false;
  const pw = "password-12345";
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam", role: "SALES", password: pw }));
  ({ user: pat } = await createTestUser(db, { email: "pat@x.au", name: "Pat", role: "PROJECT_MANAGER", password: pw }));
  apex = await db.company.create({ data: { name: "Apex Builders", abn: "51 824 753 556", typeId: await opt("company_type", "BUILDER") } });
});

describe("done when: a new job's deposit invoice goes to MYOB and its payment comes back", () => {
  it("raises the deposit invoice in MYOB under the builder, then shows Paid once paid in MYOB", async () => {
    await connect();
    const job = await newJob();

    const inv = await depositOf(job.id);
    expect(inv).toMatchObject({ status: "UNPAID", amountCents: 1_455_000, externalNumber: "00000001", lastError: null });
    expect(myob.customers).toHaveLength(1);
    expect(myob.customers[0].CompanyName).toBe("Apex Builders");
    expect((await db.company.findUniqueOrThrow({ where: { id: apex.id } })).accountingId).toBe(myob.customers[0].UID);

    const sent = myob.invoices.get(inv.externalId!)!.body as any;
    expect(sent).toMatchObject({
      Customer: { UID: myob.customers[0].UID },
      CustomerPurchaseOrderNumber: job.number,
      IsTaxInclusive: true,
      Date: `${TODAY.toISOString().slice(0, 10)}T00:00:00`,
    });
    expect(sent.Lines).toEqual([expect.objectContaining({
      Total: 14550, Account: { UID: "acc-4-1000" }, TaxCode: { UID: "tax-gst" },
      Description: `Deposit for job ${job.number} (quote Q-2027-0001 Rev A)`,
    })]);

    expect((await checkPayment(inv.id)).status).toBe("UNPAID");
    myob.pay(inv.externalId!, "2027-01-20");
    const paid = await checkPayment(inv.id);
    expect(paid).toMatchObject({ status: "PAID", balanceCents: 0, paidOn: dateOnly("2027-01-20") });
  });

  it("uses the builder's existing MYOB customer card instead of making a second one", async () => {
    await connect();
    myob.customers.push({ UID: "cust-existing", CompanyName: "Apex Builders", body: {} });
    const job = await newJob();
    expect(myob.customers).toHaveLength(1);
    expect((await db.company.findUniqueOrThrow({ where: { id: apex.id } })).accountingId).toBe("cust-existing");
    await newJob("Q-2027-0002"); // second job: linked card, no search
    expect(myob.requests.filter((r) => r.path.startsWith("/accountright/cf-1/Contact/Customer?")).length).toBe(1);
    expect((await depositOf(job.id)).status).toBe("UNPAID");
  });
});

describe("when MYOB is not available", () => {
  it("still creates the job; the invoice waits as Not sent with the reason, and sends later", async () => {
    const job = await newJob();
    const waiting = await depositOf(job.id);
    expect(waiting.status).toBe("NOT_SENT");
    expect(waiting.lastError).toMatch(/not connected/i);
    expect(myob.invoices.size).toBe(0);

    await connect();
    expect(await syncAccounting()).toEqual({ sent: 1, checked: 0 });
    expect((await depositOf(job.id)).status).toBe("UNPAID");
    expect(myob.invoices.size).toBe(1);
  });

  it("records MYOB's refusal (e.g. a wrong income account) and does not mark it sent", async () => {
    await connect();
    await saveMyobOptions({ companyFileId: "cf-1", incomeAccount: "4-9999", gstCode: "GST" });
    const job = await newJob();
    const inv = await depositOf(job.id);
    expect(inv.status).toBe("NOT_SENT");
    expect(inv.lastError).toMatch(/Account 4-9999 was not found/);
    expect(inv.sendingAt).toBeNull();
  });

  it("an invoice MYOB created is not raised again when reading its number back fails", async () => {
    await connect();
    myob.failInvoiceReads = true;
    const job = await newJob();
    const inv = await depositOf(job.id);
    expect(inv).toMatchObject({ status: "UNPAID", externalNumber: "" });
    expect(inv.externalId).toMatch(/^inv-/);
    myob.failInvoiceReads = false;
    await sendInvoice(inv.id);
    await syncAccounting();
    expect(myob.invoices.size).toBe(1);
    // The next payment check fills in the number that could not be read.
    expect((await depositOf(job.id)).externalNumber).toBe("00000001");
  });

  it("builds the MYOB return address from APP_URL, with or without a trailing slash", () => {
    const before = process.env.APP_URL;
    try {
      for (const url of ["https://crm.example.au", "https://crm.example.au/"]) {
        process.env.APP_URL = url;
        expect(myobRedirectUri("http://ignored")).toBe("https://crm.example.au/settings/accounting/callback");
      }
      delete process.env.APP_URL;
      expect(myobRedirectUri("http://localhost:3000")).toBe("http://localhost:3000/settings/accounting/callback");
    } finally {
      if (before === undefined) delete process.env.APP_URL; else process.env.APP_URL = before;
    }
  });

  it("never sends the same invoice twice", async () => {
    await connect();
    const job = await newJob();
    const inv = await depositOf(job.id);
    await sendInvoice(inv.id);
    await Promise.all([sendInvoice(inv.id), sendInvoice(inv.id)]);
    expect(myob.invoices.size).toBe(1);
  });
});

describe("MYOB connector", () => {
  it("sends MYOB's required headers and renews an expired sign-in", async () => {
    await connect();
    await myobTokenStore.set({ accessToken: "expired", refreshToken: "refresh-0", expiresAt: Date.now() - 1 });
    const adapter = new MyobAdapter(
      { clientId: "test-client-id", clientSecret: "test-client-secret", companyFileId: "cf-1", incomeAccount: "4-1000", gstCode: "GST" },
      myobTokenStore,
    );
    const before = myob.refreshed;
    await adapter.ensureCustomer({ name: "O'Brien Homes" });
    expect(myob.refreshed).toBe(before + 1);
    expect((await myobTokenStore.get())!.accessToken).toBe(myob.validToken);
    const call = myob.requests.find((r) => r.path.startsWith("/accountright/cf-1/Contact/Customer?"))!;
    expect(call.headers["x-myobapi-version"]).toBe("v2");
    expect(decodeURIComponent(call.path)).toContain("CompanyName eq 'O''Brien Homes'");
  });

  it("retries once with a new sign-in when MYOB rejects the token", async () => {
    await connect();
    myob.validToken = "rotated-elsewhere";
    const adapter = new MyobAdapter(
      { clientId: "test-client-id", clientSecret: "test-client-secret", companyFileId: "cf-1", incomeAccount: "4-1000", gstCode: "GST" },
      myobTokenStore,
    );
    await expect(adapter.ensureCustomer({ name: "Apex Builders" })).resolves.toMatch(/^cust-/);
  });

  it("stores the MYOB sign-in sealed, not as plain text", async () => {
    await connect();
    const row = await db.setting.findUniqueOrThrow({ where: { key: "myob_tokens" } });
    expect(row.value).not.toContain("refresh-0");
  });
});
