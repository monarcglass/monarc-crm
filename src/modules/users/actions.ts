"use server";

import { revalidatePath } from "next/cache";
import type { Role } from "@prisma/client";
import { requirePermission } from "@/modules/auth/session";
import { ROLES } from "@/modules/auth/permissions";
import { addUser, UserError } from "./service";

export type AddUserState = { error?: string; added?: string };

export async function addUserAction(_: AddUserState, form: FormData): Promise<AddUserState> {
  const actor = await requirePermission("settings.manage");
  const role = String(form.get("role") ?? "") as Role;
  if (!ROLES.includes(role)) return { error: "Choose a role." };
  try {
    const user = await addUser(actor, {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      role,
    });
    revalidatePath("/settings/users");
    return { added: user.email };
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
}
