import type { Lead, User } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";
import { LISTS, optionByKey } from "@/modules/lists/service";
import { getSetting, setSetting, SETTINGS } from "@/modules/settings/service";

export class EnquiryError extends Error {}

export type WebsiteEnquiry = {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  suburb?: string | null;
  message?: string | null;
};

const MAX = { name: 100, email: 200, phone: 40, suburb: 100, message: 5000 };

function cleaned(value: string | null | undefined, max: number): string | null {
  const s = (value ?? "").trim();
  return s ? s.slice(0, max) : null;
}

/** Who gets website leads: the chosen owner if still active, otherwise the first director. */
export async function websiteLeadOwner(): Promise<User> {
  const id = await getSetting(SETTINGS.websiteLeadOwnerId);
  const chosen = id ? await db.user.findUnique({ where: { id } }) : null;
  if (chosen?.active && (can(chosen.role, "leads.manage") || can(chosen.role, "leads.all"))) return chosen;
  const director = await db.user.findFirst({
    where: { role: "DIRECTOR", active: true },
    orderBy: { createdAt: "asc" },
  });
  if (!director) throw new Error("No active director to receive website enquiries");
  return director;
}

export async function setWebsiteLeadOwner(actor: Pick<User, "role">, ownerId: string): Promise<void> {
  if (!can(actor.role, "settings.manage")) throw new EnquiryError("You cannot change settings.");
  const owner = await db.user.findUnique({ where: { id: ownerId } });
  if (!owner?.active || !(can(owner.role, "leads.manage") || can(owner.role, "leads.all"))) {
    throw new EnquiryError("That person cannot take leads.");
  }
  await setSetting(SETTINGS.websiteLeadOwnerId, owner.id);
}

/**
 * The one way website enquiries enter the CRM. Creates (or reuses, matched
 * on email) the contact, then a lead with source Website in New enquiry.
 */
export async function receiveWebsiteEnquiry(input: WebsiteEnquiry): Promise<Lead> {
  const firstName = cleaned(input.firstName, MAX.name);
  const lastName = cleaned(input.lastName, MAX.name);
  const email = cleaned(input.email, MAX.email)?.toLowerCase() ?? null;
  const phone = cleaned(input.phone, MAX.phone);
  const suburb = cleaned(input.suburb, MAX.suburb);
  const message = cleaned(input.message, MAX.message);
  if (!firstName || !lastName) throw new EnquiryError("Please enter your first and last name.");
  if (!email && !phone) throw new EnquiryError("Please enter an email or phone number so we can reply.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new EnquiryError("Please check your email address.");

  const [source, stage, owner] = await Promise.all([
    optionByKey(LISTS.leadSource, "WEBSITE"),
    optionByKey(LISTS.leadStage, "NEW_ENQUIRY"),
    websiteLeadOwner(),
  ]);

  const existing = email
    ? await db.contact.findFirst({ where: { email }, orderBy: { createdAt: "asc" } })
    : null;
  const contact =
    existing ??
    (await db.contact.create({ data: { firstName, lastName, email, phone } }));

  const notes = [
    "Website enquiry.",
    suburb && `Suburb: ${suburb}`,
    existing && phone && phone !== existing.phone && `Phone given: ${phone}`,
    message && `Message:\n${message}`,
  ]
    .filter(Boolean)
    .join("\n");

  return db.lead.create({
    data: {
      contactId: contact.id,
      companyId: contact.companyId,
      sourceId: source.id,
      stageId: stage.id,
      ownerId: owner.id,
      notes,
    },
  });
}
