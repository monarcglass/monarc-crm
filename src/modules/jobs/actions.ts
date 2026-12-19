"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/modules/auth/session";
import { parseAudToCents } from "@/lib/money";
import { parseDateOnly } from "@/lib/format";
import { acceptQuoteAndCreateJob, ConvertError, declineQuote } from "./convert";
import { NumberFormatError, setJobNumberFormat } from "./numbering";

export type FormState = { error?: string; saved?: boolean };

export async function acceptQuoteAction(quoteId: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("quotes.manage", "quotes.all");
  const depositCents = parseAudToCents(String(form.get("deposit") ?? ""));
  if (depositCents === null || Number.isNaN(depositCents)) return { error: "Enter the deposit received, in dollars." };
  const depositReceivedOn = parseDateOnly(String(form.get("depositReceivedOn") ?? ""));
  if (!depositReceivedOn || depositReceivedOn === "bad") return { error: "Enter the date the deposit was received." };
  let jobId: string;
  try {
    ({ id: jobId } = await acceptQuoteAndCreateJob(actor, quoteId, {
      depositCents,
      depositReceivedOn,
      projectManagerId: String(form.get("projectManagerId") ?? ""),
    }));
  } catch (e) {
    if (e instanceof ConvertError) return { error: e.message };
    throw e;
  }
  redirect(`/jobs/${jobId}`);
}

export async function declineQuoteAction(quoteId: string, companyId: string): Promise<void> {
  const actor = await requirePermission("quotes.manage", "quotes.all");
  try {
    await declineQuote(actor, quoteId);
  } catch (e) {
    if (!(e instanceof ConvertError)) throw e;
  }
  revalidatePath(`/companies/${companyId}`);
}

export async function setJobNumberFormatAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("settings.manage");
  try {
    await setJobNumberFormat(actor, String(form.get("format") ?? ""));
  } catch (e) {
    if (e instanceof NumberFormatError) return { error: e.message };
    throw e;
  }
  revalidatePath("/settings/quotes");
  return { saved: true };
}
