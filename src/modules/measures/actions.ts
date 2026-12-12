"use server";

import { redirect } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { FileError } from "@/modules/files/service";
import { addOpening, addSite, MeasureError } from "./service";

export type FormState = { error?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

export async function addSiteAction(leadId: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("measures.manage", "leads.all");
  let id: string;
  try {
    ({ id } = await addSite(actor, leadId, {
      address: field(form, "address"),
      jobTypeId: field(form, "jobTypeId"),
      accessNotes: field(form, "accessNotes"),
      balId: field(form, "balId"),
      windId: field(form, "windId"),
    }));
  } catch (e) {
    if (e instanceof MeasureError) return { error: e.message };
    throw e;
  }
  redirect(`/sites/${id}`);
}

export async function addOpeningAction(siteId: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("measures.manage", "leads.all");
  let code: string;
  try {
    ({ code } = await addOpening(actor, siteId, {
      code: field(form, "code"),
      location: field(form, "location"),
      widthMm: field(form, "widthMm"),
      heightMm: field(form, "heightMm"),
      revealMm: field(form, "revealMm"),
      sill: field(form, "sill"),
      wallTypeId: field(form, "wallTypeId"),
      access: field(form, "access"),
      photos: form.getAll("photos").filter((f): f is File => f instanceof File),
    }));
  } catch (e) {
    if (e instanceof MeasureError || e instanceof FileError) return { error: e.message };
    throw e;
  }
  redirect(`/sites/${siteId}?saved=${encodeURIComponent(code)}`);
}
