"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/modules/auth/session";
import { parseSignedAudToCents } from "@/lib/money";
import { parseDateOnly } from "@/lib/format";
import { FileError, readPdfOrPhoto } from "@/modules/files/service";
import { addVariation, updateVariationStatus, VariationError } from "./service";

export type FormState = { error?: string };

async function readForm(form: FormData) {
  const approvedOn = parseDateOnly(String(form.get("approvedOn") ?? ""));
  if (approvedOn === "bad") throw new VariationError("Enter a valid approval date.");
  const upload = form.get("approval");
  const file = await readPdfOrPhoto(upload instanceof File ? upload : null);
  return {
    statusKey: String(form.get("statusKey") ?? ""),
    approvedOn,
    file: file && { bytes: file.bytes, fileName: file.file.name, contentType: file.type, ext: file.ext },
  };
}

export async function addVariationAction(jobId: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireUser();
  try {
    const valueCents = parseSignedAudToCents(String(form.get("value") ?? ""));
    if (valueCents === null) return { error: "Enter the variation value in dollars (use a minus sign for a credit)." };
    await addVariation(actor, jobId, { ...(await readForm(form)), description: String(form.get("description") ?? ""), valueCents });
  } catch (e) {
    if (e instanceof VariationError || e instanceof FileError) return { error: e.message };
    throw e;
  }
  revalidatePath(`/jobs/${jobId}`);
  revalidatePath("/jobs");
  redirect(`/jobs/${jobId}#variations`);
}

export async function updateVariationAction(variationId: string, jobId: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await requireUser();
  try {
    await updateVariationStatus(actor, variationId, await readForm(form));
  } catch (e) {
    if (e instanceof VariationError || e instanceof FileError) return { error: e.message };
    throw e;
  }
  revalidatePath(`/jobs/${jobId}`);
  revalidatePath("/jobs");
  redirect(`/jobs/${jobId}#variations`);
}
