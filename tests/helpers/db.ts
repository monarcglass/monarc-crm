import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { generateSecret } from "otplib";

/** Empties every table. Only ever point this at the test database. */
export async function resetDatabase(db: PrismaClient) {
  if (!process.env.DATABASE_URL?.includes("test")) {
    throw new Error("Refusing to reset a database whose name does not contain 'test'");
  }
  await db.user.deleteMany();
}

/** Creates a user with two-factor already set up, for tests. */
export async function createTestUser(
  db: PrismaClient,
  { email, name, role, password }: { email: string; name: string; role: Role; password: string },
) {
  const totpSecret = generateSecret();
  const user = await db.user.create({
    data: {
      email,
      name,
      role,
      passwordHash: await bcrypt.hash(password, 4),
      totpSecret,
      totpEnabled: true,
    },
  });
  return { user, totpSecret };
}
