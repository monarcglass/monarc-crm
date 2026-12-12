"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/modules/auth/session";
import { db } from "@/lib/db";
import { canSeeJob } from "@/modules/jobs/service";
import { AccountingError } from "./adapter";
import { saveMyobOptions } from "./connection";
import { checkPayment, sendInvoice, syncAccounting } from "./invoices";

export type FormState = { error?: string; saved?: boolean; message?: string };

async function invoiceFor(invoiceId: string) {
  const actor = await requirePermission("invoices.manage");
  const invoice = await db.invoice.findUnique({ where: { id: invoiceId }, include: { job: true } });
  if (!invoice || !canSeeJob(actor, invoice.job)) throw new Error("Invoice not found");
  return invoice;
}

export async function sendInvoiceAction(invoiceId: string): Promise<void> {
  const invoice = await invoiceFor(invoiceId);
  await sendInvoice(invoice.id);
  revalidatePath(`/jobs/${invoice.jobId}`);
}

export async function checkPaymentAction(invoiceId: string): Promise<void> {
  const invoice = await invoiceFor(invoiceId);
  await checkPayment(invoice.id);
  revalidatePath(`/jobs/${invoice.jobId}`);
}

export async function saveMyobOptionsAction(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("settings.manage");
  const companyFileId = String(form.get("companyFileId") ?? "").trim();
  const incomeAccount = String(form.get("incomeAccount") ?? "").trim();
  const gstCode = String(form.get("gstCode") ?? "").trim().toUpperCase() || "GST";
  if (!companyFileId) return { error: "Choose the MYOB company file." };
  if (!/^\d-\d{4}$/.test(incomeAccount)) return { error: "Enter the income account number as MYOB shows it, e.g. 4-1000." };
  if (!/^[A-Z0-9]{1,3}$/.test(gstCode)) return { error: "Enter the MYOB tax code for GST, e.g. GST." };
  await saveMyobOptions({ companyFileId, incomeAccount, gstCode });
  revalidatePath("/settings/accounting");
  return { saved: true };
}

export async function syncNowAction(): Promise<FormState> {
  await requirePermission("settings.manage");
  try {
    const { sent, checked } = await syncAccounting();
    return { message: `Tried to send ${sent} invoice(s) and checked ${checked} for payment.` };
  } catch (e) {
    if (e instanceof AccountingError) return { error: e.message };
    throw e;
  }
}
