"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/modules/auth/session";
import { EnquiryError, receiveWebsiteEnquiry, setWebsiteLeadOwner } from "./service";

export type EnquiryState = { error?: string; sent?: boolean };

export async function submitEnquiryAction(_: EnquiryState, form: FormData): Promise<EnquiryState> {
  // Hidden field people never see. Bots fill it in; say thanks and drop it.
  if (String(form.get("company_website") ?? "")) return { sent: true };
  try {
    await receiveWebsiteEnquiry({
      firstName: String(form.get("firstName") ?? ""),
      lastName: String(form.get("lastName") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      suburb: String(form.get("suburb") ?? ""),
      message: String(form.get("message") ?? ""),
    });
  } catch (e) {
    if (e instanceof EnquiryError) return { error: e.message };
    throw e;
  }
  return { sent: true };
}

export type OwnerState = { error?: string; saved?: boolean };

export async function setWebsiteLeadOwnerAction(_: OwnerState, form: FormData): Promise<OwnerState> {
  const actor = await requirePermission("settings.manage");
  try {
    await setWebsiteLeadOwner(actor, String(form.get("ownerId") ?? ""));
  } catch (e) {
    if (e instanceof EnquiryError) return { error: e.message };
    throw e;
  }
  revalidatePath("/settings/website");
  return { saved: true };
}
