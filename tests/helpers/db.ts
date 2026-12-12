import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { generateSecret } from "otplib";

/** Empties every table. Only ever point this at the test database. */
export async function resetDatabase(db: PrismaClient) {
  if (!process.env.DATABASE_URL?.includes("test")) {
    throw new Error("Refusing to reset a database whose name does not contain 'test'");
  }
  // Children first. ListOption rows are starting data from migrations, so they stay.
  await db.document.deleteMany();
  await db.quote.deleteMany();
  await db.opening.deleteMany();
  await db.site.deleteMany();
  await db.setting.deleteMany();
  await db.lead.deleteMany();
  await db.jobContact.deleteMany();
  await db.job.deleteMany();
  await db.contact.deleteMany();
  await db.company.deleteMany();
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
