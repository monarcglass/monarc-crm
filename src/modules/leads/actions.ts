"use server";

import { redirect } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { parseAudToCents } from "@/lib/money";
import { parseDateOnly } from "@/lib/format";
import { revalidatePath } from "next/cache";
import { addLead, LeadsError, moveLead } from "./service";

export type FormState = { error?: string };

export async function addLeadAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("leads.manage", "leads.all");
  const value = parseAudToCents(String(form.get("estimatedValue") ?? ""));
  if (Number.isNaN(value)) return { error: "Enter the estimated value as an amount in dollars." };
  const nextActionDate = parseDateOnly(String(form.get("nextActionDate") ?? ""));
  if (nextActionDate === "bad") return { error: "Enter a valid next action date." };
  try {
    await addLead(actor, {
      contactId: String(form.get("contactId") ?? ""),
      sourceId: String(form.get("sourceId") ?? ""),
      ownerId: String(form.get("ownerId") ?? "") || null,
      estimatedValueCents: value,
      nextActionDate,
      notes: String(form.get("notes") ?? ""),
    });
  } catch (e) {
    if (e instanceof LeadsError) return { error: e.message };
    throw e;
  }
  redirect("/leads");
}

export async function moveLeadAction(
  leadId: string,
  stageId: string,
  lostReasonId: string | null,
): Promise<FormState> {
  const actor = await requirePermission("leads.manage", "leads.all");
  try {
    await moveLead(actor, leadId, stageId, lostReasonId);
  } catch (e) {
    if (e instanceof LeadsError) return { error: e.message };
    throw e;
  }
  revalidatePath("/leads");
  return {};
}
