"use server";

import { revalidatePath } from "next/cache";
import { requirePermission, requireUser } from "@/modules/auth/session";
import { FollowUpError, markFollowedUp, setFollowUpDays } from "./follow-up";

export type FormState = { error?: string; saved?: boolean };

export async function markFollowedUpAction(quoteId: string): Promise<FormState> {
  const actor = await requireUser();
  try {
    await markFollowedUp(actor, quoteId);
  } catch (e) {
    if (e instanceof FollowUpError) return { error: e.message };
    throw e;
  }
  revalidatePath("/");
  return {};
}

export async function setFollowUpDaysAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("settings.manage");
  try {
    await setFollowUpDays(actor, Number(String(form.get("days") ?? "").trim()));
  } catch (e) {
    if (e instanceof FollowUpError) return { error: e.message };
    throw e;
  }
  revalidatePath("/settings/quotes");
  return { saved: true };
}
