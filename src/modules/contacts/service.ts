import type { Company, Contact, User } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";
import { LISTS } from "@/modules/lists/service";
import { clean, formatAbn, isValidAbn } from "./validation";

export class ContactsError extends Error {}

type Actor = Pick<User, "role">;

function assertCanManage(actor: Actor) {
  if (!can(actor.role, "contacts.manage")) {
    throw new ContactsError("Your role cannot add companies or contacts.");
  }
}

export type NewCompany = {
  name: string;
  typeId: string;
  abn?: string | null;
  address?: string | null;
  paymentTerms?: string | null;
  notes?: string | null;
};

export async function addCompany(actor: Actor, input: NewCompany): Promise<Company> {
  assertCanManage(actor);
  const name = clean(input.name);
  if (!name) throw new ContactsError("Enter the company name.");
  const type = input.typeId
    ? await db.listOption.findFirst({ where: { id: input.typeId, list: LISTS.companyType, active: true } })
    : null;
  if (!type) throw new ContactsError("Choose the company type.");
  let abn = clean(input.abn);
  if (abn) {
    if (!isValidAbn(abn)) throw new ContactsError("That ABN is not valid. It should be 11 digits.");
    abn = formatAbn(abn);
  }
  return db.company.create({
    data: {
      name,
      typeId: type.id,
      abn,
      address: clean(input.address),
      paymentTerms: clean(input.paymentTerms),
      notes: clean(input.notes),
    },
  });
}

export type NewContact = {
  firstName: string;
  lastName: string;
  phone?: string | null;
  email?: string | null;
  role?: string | null;
  companyId?: string | null;
};

export async function addContact(actor: Actor, input: NewContact): Promise<Contact> {
  assertCanManage(actor);
  const firstName = clean(input.firstName);
  const lastName = clean(input.lastName);
  const phone = clean(input.phone);
  const email = clean(input.email)?.toLowerCase() ?? null;
  if (!firstName || !lastName) throw new ContactsError("Enter a first and last name.");
  if (!phone && !email) throw new ContactsError("Enter a phone number or an email.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ContactsError("Enter a valid email.");
  const companyId = clean(input.companyId);
  if (companyId && !(await db.company.findUnique({ where: { id: companyId } }))) {
    throw new ContactsError("That company no longer exists.");
  }
  return db.contact.create({
    data: { firstName, lastName, phone, email, role: clean(input.role), companyId },
  });
}

export function listCompanies() {
  return db.company.findMany({
    orderBy: { name: "asc" },
    include: { type: true, _count: { select: { contacts: true } } },
  });
}

export function getCompany(id: string) {
  return db.company.findUnique({
    where: { id },
    include: { type: true, contacts: { orderBy: [{ lastName: "asc" }, { firstName: "asc" }] } },
  });
}

export function listContacts() {
  return db.contact.findMany({
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    include: { company: true },
  });
}

export function getContact(id: string) {
  return db.contact.findUnique({ where: { id }, include: { company: { include: { type: true } } } });
}
