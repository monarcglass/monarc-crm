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

/**
 * Moves a lead to another stage. Moving to Lost needs a lost reason;
 * moving anywhere else clears it. Sales may only move their own leads.
 */
export async function moveLead(
  actor: Actor,
  leadId: string,
  stageId: string,
  lostReasonId?: string | null,
): Promise<Lead> {
  const lead = await db.lead.findUnique({ where: { id: leadId } });
  if (!lead || !canWorkOn(actor, lead)) throw new LeadsError("That lead is not yours to move.");
  const stage = await db.listOption.findFirst({ where: { id: stageId, list: LISTS.leadStage } });
  if (!stage) throw new LeadsError("Choose a stage.");

  let reasonId: string | null = null;
  if (stage.key === "LOST") {
    const reason = lostReasonId
      ? await db.listOption.findFirst({ where: { id: lostReasonId, list: LISTS.lostReason, active: true } })
      : null;
    if (!reason) throw new LeadsError("Choose why the lead was lost.");
    reasonId = reason.id;
  }
  return db.lead.update({ where: { id: lead.id }, data: { stageId: stage.id, lostReasonId: reasonId } });
}

/** Whether the actor may see and work on this lead. */
export function canWorkOn(actor: Actor, lead: Pick<Lead, "ownerId">) {
  if (can(actor.role, "leads.all")) return true;
  return can(actor.role, "leads.manage") && lead.ownerId === actor.id;
}

/** The pipeline: every stage in order, with the leads the actor may see. */
export async function pipeline(actor: Actor) {
  const [stages, leads] = await Promise.all([
    listOptions(LISTS.leadStage),
    db.lead.findMany({
      where: can(actor.role, "leads.all") ? {} : { ownerId: actor.id },
      include: { contact: true, company: true, source: true, owner: true, lostReason: true },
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

/** One lead with what its page shows, or null if missing or not the actor's. */
export async function getLeadFor(actor: Actor, id: string) {
  const lead = await db.lead.findUnique({
    where: { id },
    include: {
      contact: true,
      company: true,
      source: true,
      stage: true,
      owner: true,
      lostReason: true,
      sites: { include: { jobType: true, _count: { select: { openings: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  return lead && canWorkOn(actor, lead) ? lead : null;
}
