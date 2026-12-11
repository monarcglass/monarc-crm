import type { Role, User } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/modules/auth/password";

export class UserError extends Error {}

export type NewUser = { name: string; email: string; role: Role; password: string };

function validate(input: NewUser): NewUser {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name) throw new UserError("Enter a name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError("Enter a valid email.");
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new UserError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  return { ...input, name, email };
}

/** Adds a user. Only roles with settings.manage may do this. Any role can hold many users. */
export async function addUser(actor: Pick<User, "role">, input: NewUser): Promise<User> {
  if (!can(actor.role, "settings.manage")) throw new UserError("You cannot add users.");
  const { name, email, role, password } = validate(input);
  if (await db.user.findUnique({ where: { email } })) {
    throw new UserError("A user with that email already exists.");
  }
  return db.user.create({
    data: { name, email, role, passwordHash: await hashPassword(password) },
  });
}

/** Creates the first director. Used once, from scripts/create-director.ts. */
export async function createFirstDirector(input: Omit<NewUser, "role">): Promise<User> {
  if (await db.user.count({ where: { role: "DIRECTOR" } })) {
    throw new UserError("A director already exists. Add more users from Settings.");
  }
  const { name, email, password } = validate({ ...input, role: "DIRECTOR" });
  return db.user.create({
    data: { name, email, role: "DIRECTOR", passwordHash: await hashPassword(password) },
  });
}

export function listUsers(): Promise<User[]> {
  return db.user.findMany({ orderBy: [{ role: "asc" }, { name: "asc" }] });
}
