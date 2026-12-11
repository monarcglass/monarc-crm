"use server";

import { redirect } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { addCompany, addContact, ContactsError } from "./service";

export type FormState = { error?: string };

export async function addCompanyAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("contacts.manage");
  let id: string;
  try {
    ({ id } = await addCompany(actor, {
      name: String(form.get("name") ?? ""),
      typeId: String(form.get("typeId") ?? ""),
      abn: String(form.get("abn") ?? ""),
      address: String(form.get("address") ?? ""),
      paymentTerms: String(form.get("paymentTerms") ?? ""),
      notes: String(form.get("notes") ?? ""),
    }));
  } catch (e) {
    if (e instanceof ContactsError) return { error: e.message };
    throw e;
  }
  redirect(`/companies/${id}`);
}

export async function addContactAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission("contacts.manage");
  let id: string;
  try {
    ({ id } = await addContact(actor, {
      firstName: String(form.get("firstName") ?? ""),
      lastName: String(form.get("lastName") ?? ""),
      phone: String(form.get("phone") ?? ""),
      email: String(form.get("email") ?? ""),
      role: String(form.get("role") ?? ""),
      companyId: String(form.get("companyId") ?? ""),
    }));
  } catch (e) {
    if (e instanceof ContactsError) return { error: e.message };
    throw e;
  }
  redirect(`/contacts/${id}`);
}
