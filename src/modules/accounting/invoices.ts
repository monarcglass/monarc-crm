import type { Invoice, User } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";
import { AccountingError } from "./adapter";
import { accountingConnection } from "./connection";

type Actor = Pick<User, "id" | "role">;

export const canManageInvoices = (actor: Actor) => can(actor.role, "invoices.manage");

const errorText = (e: unknown) =>
  e instanceof AccountingError ? e.message : "Could not reach the accounting system. Try again later.";

/**
 * Sends a NOT_SENT invoice to the accounting system: links the builder to its
 * customer card (creating one if needed), then raises the invoice. A failure is
 * recorded on the invoice so it can be retried; it never blocks the job.
 */
export async function sendInvoice(invoiceId: string): Promise<Invoice> {
  const connection = await accountingConnection();
  if (!connection.ready) {
    return db.invoice.update({ where: { id: invoiceId }, data: { lastError: connection.reason } });
  }
  // Claim it, so two people pressing Send at once cannot raise it twice.
  const stale = new Date(Date.now() - 5 * 60_000);
  const claimed = await db.invoice.updateMany({
    where: { id: invoiceId, status: "NOT_SENT", OR: [{ sendingAt: null }, { sendingAt: { lt: stale } }] },
    data: { sendingAt: new Date() },
  });
  const invoice = await db.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { job: { include: { company: true, quote: true } } },
  });
  if (claimed.count === 0) return invoice;
  const { adapter } = connection;
  const { job } = invoice;
  try {
    const customerRef = await adapter.ensureCustomer({
      name: job.company.name, abn: job.company.abn, existingRef: job.company.accountingId,
    });
    if (customerRef !== job.company.accountingId) {
      await db.company.update({ where: { id: job.companyId }, data: { accountingId: customerRef } });
    }
    const created = await adapter.createInvoice({
      customerRef,
      reference: job.number,
      description: `Deposit for job ${job.number} (quote ${job.quote.number} Rev ${job.quote.revision})`,
      date: invoice.issuedOn,
      amountCentsIncGst: invoice.amountCents,
    });
    return db.invoice.update({
      where: { id: invoiceId },
      data: {
        status: "UNPAID", externalId: created.externalId, externalNumber: created.externalNumber,
        balanceCents: invoice.amountCents, sentAt: new Date(), sendingAt: null, lastError: null,
      },
    });
  } catch (e) {
    if (!(e instanceof AccountingError)) console.error("Sending invoice failed", e);
    return db.invoice.update({ where: { id: invoiceId }, data: { sendingAt: null, lastError: errorText(e) } });
  }
}

/** Reads an UNPAID invoice's payment status back from the accounting system. */
export async function checkPayment(invoiceId: string): Promise<Invoice> {
  const invoice = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  if (invoice.status !== "UNPAID" || !invoice.externalId) return invoice;
  const connection = await accountingConnection();
  if (!connection.ready) return db.invoice.update({ where: { id: invoiceId }, data: { lastError: connection.reason } });
  try {
    const s = await connection.adapter.paymentStatus(invoice.externalId);
    return db.invoice.update({
      where: { id: invoiceId },
      data: {
        status: s.paid ? "PAID" : "UNPAID",
        balanceCents: s.balanceCents,
        dueDate: s.dueDate,
        paidOn: s.paid ? s.paidOn : null,
        externalNumber: invoice.externalNumber || s.externalNumber,
        checkedAt: new Date(),
        lastError: null,
      },
    });
  } catch (e) {
    if (!(e instanceof AccountingError)) console.error("Checking payment failed", e);
    return db.invoice.update({ where: { id: invoiceId }, data: { lastError: errorText(e) } });
  }
}

/** Sends anything not yet sent and checks payment on everything unpaid. Run on a schedule. */
export async function syncAccounting() {
  const toSend = await db.invoice.findMany({ where: { status: "NOT_SENT" }, select: { id: true } });
  const toCheck = await db.invoice.findMany({ where: { status: "UNPAID" }, select: { id: true } });
  for (const { id } of toSend) await sendInvoice(id);
  for (const { id } of toCheck) await checkPayment(id);
  return { sent: toSend.length, checked: toCheck.length };
}

export function invoicesForJob(jobId: string) {
  return db.invoice.findMany({ where: { jobId }, orderBy: { createdAt: "asc" } });
}
