"use server";

import { redirect } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { parseAudToCents } from "@/lib/money";
import { parseDateOnly } from "@/lib/format";
import { FileError, readPdf } from "@/modules/files/service";
import { importQuote, QuoteError } from "./import";

export type FormState = { error?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

/** The manual quote form. It hands everything to importQuote, the single entry point. */
export async function logQuoteAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("quotes.manage", "quotes.all");
  const valueCents = parseAudToCents(field(form, "value"));
  if (valueCents === null || Number.isNaN(valueCents)) return { error: "Enter the quote value in dollars (ex GST)." };
  const sentDate = parseDateOnly(field(form, "sentDate"));
  if (!sentDate || sentDate === "bad") return { error: "Enter the date the quote was sent." };
  const validUntil = parseDateOnly(field(form, "validUntil"));
  if (validUntil === "bad") return { error: "Enter a valid validity date." };

  let companyId: string;
  try {
    const upload = form.get("pdf");
    const pdf = await readPdf(upload instanceof File ? upload : null);
    ({ companyId } = await importQuote(actor, {
      number: field(form, "number"),
      revision: field(form, "revision"),
      companyId: field(form, "companyId"),
      leadId: field(form, "leadId") || null,
      valueCents,
      statusKey: field(form, "statusKey"),
      sentDate,
      validUntil,
      v6Reference: field(form, "v6Reference"),
      notes: field(form, "notes"),
      pdf: pdf && { bytes: pdf.bytes, fileName: pdf.file.name },
    }));
  } catch (e) {
    if (e instanceof QuoteError || e instanceof FileError) return { error: e.message };
    throw e;
  }
  redirect(`/companies/${companyId}`);
}
