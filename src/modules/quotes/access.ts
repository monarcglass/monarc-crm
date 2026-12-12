import type { Quote, User } from "@prisma/client";
import { can } from "@/modules/auth/permissions";

type Actor = Pick<User, "id" | "role">;

export function canLogQuotes(actor: Pick<User, "role">) {
  return can(actor.role, "quotes.manage") || can(actor.role, "quotes.all");
}

/** Sales see the quotes they own; roles with quotes.all see every quote. */
export function canSeeQuote(actor: Actor, quote: Pick<Quote, "ownerId">) {
  if (can(actor.role, "quotes.all")) return true;
  return can(actor.role, "quotes.manage") && quote.ownerId === actor.id;
}

/** Prisma filter for the quotes an actor may see. */
export function visibleQuotes(actor: Actor) {
  return can(actor.role, "quotes.all") ? {} : { ownerId: actor.id };
}
