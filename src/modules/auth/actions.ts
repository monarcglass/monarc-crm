"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { checkPassword } from "./password";
import { verifyCodeWithLockout } from "./code-lockout";
import { getSession } from "./session";

export type FormState = { error?: string };

export async function loginWithPassword(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.active || !(await checkPassword(password, user.passwordHash))) {
    return { error: "Email or password is incorrect." };
  }
  const session = await getSession();
  session.userId = user.id;
  session.stage = "pending";
  await session.save();
  redirect("/login/two-factor");
}

export async function verifyTwoFactor(_: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (session.stage !== "pending" || !session.userId) redirect("/login");
  const result = await verifyCodeWithLockout(session.userId, String(form.get("code") ?? ""));
  if (!result) redirect("/login");
  if (!result.ok) return { error: result.error };
  session.stage = "full";
  await session.save();
  redirect("/");
}

export async function logout(): Promise<void> {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}
