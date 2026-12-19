import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { can, type Permission } from "./permissions";

// A session is "pending" after the password step and "full" after two-factor.
export type SessionData = { userId?: string; stage?: "pending" | "full" };

function sessionOptions(): SessionOptions {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters");
  }
  return {
    password,
    cookieName: "monarc_session",
    ttl: 60 * 60 * 12, // 12 hours
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    },
  };
}

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions());
}

/** The signed-in user (password and two-factor both passed), or null. */
export async function currentUser(): Promise<User | null> {
  const session = await getSession();
  if (session.stage !== "full" || !session.userId) return null;
  const user = await db.user.findUnique({ where: { id: session.userId } });
  return user?.active ? user : null;
}

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

/** For pages, actions and routes: sends users with none of the permissions to the no-access page. */
export async function requirePermission(...permissions: Permission[]): Promise<User> {
  const user = await requireUser();
  if (!permissions.some((p) => can(user.role, p))) redirect("/no-access");
  return user;
}
