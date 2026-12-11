"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { checkPassword } from "./password";
import { checkTwoFactorCode } from "./two-factor";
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
  const user = await db.user.findUnique({ where: { id: session.userId } });
  if (!user || !user.active || !user.totpSecret) redirect("/login");

  const code = String(form.get("code") ?? "");
  if (!(await checkTwoFactorCode(user.totpSecret, code))) {
    return { error: "That code is not right. Check the time on your phone and try again." };
  }
  if (!user.totpEnabled) {
    await db.user.update({ where: { id: user.id }, data: { totpEnabled: true } });
  }
  session.stage = "full";
  await session.save();
  redirect("/");
}

export async function logout(): Promise<void> {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}
