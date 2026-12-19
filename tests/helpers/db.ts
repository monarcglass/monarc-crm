import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { generateSecret } from "otplib";

/** Empties every table. Only ever point this at the test database. */
export async function resetDatabase(db: PrismaClient) {
  if (!process.env.DATABASE_URL?.includes("test")) {
    throw new Error("Refusing to reset a database whose name does not contain 'test'");
  }
  // Children first. ListOption rows are starting data from migrations, so they stay.
  await db.timeEntry.deleteMany();
  await db.worker.deleteMany();
  await db.document.deleteMany();
  await db.jobContact.deleteMany();
  await db.variation.deleteMany();
  await db.invoice.deleteMany();
  await db.job.deleteMany();
  await db.quote.deleteMany();
  await db.opening.deleteMany();
  await db.site.deleteMany();
  await db.setting.deleteMany();
  await db.lead.deleteMany();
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

/** Creates a complete job (with its accepted quote) for tests that only need a job to exist. */
export async function createTestJob(
  db: PrismaClient,
  { number, companyId, contactIds = [] }: { number: string; companyId: string; contactIds?: string[] },
) {
  const pm =
    (await db.user.findFirst({ where: { role: "PROJECT_MANAGER" } })) ??
    (await createTestUser(db, { email: `pm-${number}@example.com`, name: "Pat PM", role: "PROJECT_MANAGER", password: "pm-password-123" })).user;
  const option = (list: string, key: string) =>
    db.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } }).then((o) => o.id);
  const quote = await db.quote.create({
    data: {
      number: `Q-${number}`, companyId, valueCents: 1_000_000, ownerId: pm.id,
      statusId: await option("quote_status", "ACCEPTED"), sentDate: new Date("2027-01-01T00:00:00Z"),
    },
  });
  return db.job.create({
    data: {
      number, companyId, quoteId: quote.id, contractValueCents: quote.valueCents, projectManagerId: pm.id,
      stageId: await option("job_stage", "DEPOSIT_RECEIVED"), depositCents: 300_000,
      depositReceivedOn: new Date("2027-01-05T00:00:00Z"),
      contacts: { create: contactIds.map((contactId) => ({ contactId })) },
    },
  });
}
