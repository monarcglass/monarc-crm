import type { Lead, User } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";
import { LISTS, listOptions, optionByKey } from "@/modules/lists/service";

export class LeadsError extends Error {}

type Actor = Pick<User, "id" | "role">;

export type NewLead = {
  contactId: string;
  sourceId: string;
  ownerId?: string | null;
  estimatedValueCents?: number | null;
  nextActionDate?: Date | null;
  notes?: string | null;
};

/**
 * Logs a new enquiry in the New enquiry stage. Sales own the leads they log;
 * roles with leads.all can give a lead to another owner.
 */
export async function addLead(actor: Actor, input: NewLead): Promise<Lead> {
  if (!can(actor.role, "leads.manage") && !can(actor.role, "leads.all")) {
    throw new LeadsError("Your role cannot log enquiries.");
  }
  const contact = input.contactId ? await db.contact.findUnique({ where: { id: input.contactId } }) : null;
  if (!contact) throw new LeadsError("Choose the contact.");
  const source = input.sourceId
    ? await db.listOption.findFirst({ where: { id: input.sourceId, list: LISTS.leadSource, active: true } })
    : null;
  if (!source) throw new LeadsError("Choose where the enquiry came from.");

  let ownerId = actor.id;
  if (input.ownerId && input.ownerId !== actor.id) {
    if (!can(actor.role, "leads.all")) throw new LeadsError("You can only log enquiries for yourself.");
    const owner = await db.user.findUnique({ where: { id: input.ownerId } });
    if (!owner?.active || !canOwnLeads(owner)) throw new LeadsError("That owner cannot take leads.");
    ownerId = owner.id;
  }

  const value = input.estimatedValueCents;
  if (value != null && (!Number.isInteger(value) || value < 0)) {
    throw new LeadsError("Enter the estimated value as an amount in dollars.");
  }
  const notes = input.notes?.trim() || null;
  const stage = await optionByKey(LISTS.leadStage, "NEW_ENQUIRY");

  return db.lead.create({
    data: {
      contactId: contact.id,
      companyId: contact.companyId,
      sourceId: source.id,
      stageId: stage.id,
      ownerId,
      estimatedValueCents: value ?? null,
      nextActionDate: input.nextActionDate ?? null,
      notes,
    },
  });
}

function canOwnLeads(user: Pick<User, "role">) {
  return can(user.role, "leads.manage") || can(user.role, "leads.all");
}

/** Active users who can own leads, for the owner dropdown. */
export async function possibleOwners() {
  const users = await db.user.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  return users.filter(canOwnLeads);
}

/** The pipeline: every stage in order, with the leads the actor may see. */
export async function pipeline(actor: Actor) {
  const [stages, leads] = await Promise.all([
    listOptions(LISTS.leadStage),
    db.lead.findMany({
      where: can(actor.role, "leads.all") ? {} : { ownerId: actor.id },
      include: { contact: true, company: true, source: true, owner: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  return stages.map((stage) => {
    const stageLeads = leads.filter((l) => l.stageId === stage.id);
    return {
      stage,
      leads: stageLeads,
      totalCents: stageLeads.reduce((sum, l) => sum + (l.estimatedValueCents ?? 0), 0),
    };
  });
}
