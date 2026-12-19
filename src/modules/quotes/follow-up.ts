import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";
import { dateOnly, daysBetween, todayInSydney } from "@/lib/format";
import { LISTS } from "@/modules/lists/service";
import { getSetting, setSetting, SETTINGS } from "@/modules/settings/service";
import { canSeeQuote } from "./access";
import { markLatest } from "./revisions";

export class FollowUpError extends Error {}

export const DEFAULT_FOLLOW_UP_DAYS = 7;
const WAITING = ["SENT", "FOLLOW_UP"]; // statuses that mean "no answer yet"

/** Days after sending (or the last follow-up) before a reminder shows. */
export async function followUpDays(): Promise<number> {
  const n = Number(await getSetting(SETTINGS.quoteFollowUpDays));
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_FOLLOW_UP_DAYS;
}

export async function setFollowUpDays(actor: Pick<User, "role">, days: number): Promise<void> {
  if (!can(actor.role, "settings.manage")) throw new FollowUpError("You cannot change settings.");
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new FollowUpError("Enter a number of days from 1 to 90.");
  await setSetting(SETTINGS.quoteFollowUpDays, String(days));
}

/**
 * Quotes the person owns that are waiting on an answer for at least the
 * follow-up period: the latest revision is Sent or Follow-up, and it was sent
 * (or last followed up) that many days ago or more. Oldest first.
 */
export async function followUpsDue(owner: Pick<User, "id">, today: Date = dateOnly(todayInSydney()), days?: number) {
  const period = days ?? (await followUpDays());
  // First only what the rule needs, across every revision (the latest is worked out from
  // them all); the builder and contact are then loaded for the few that are due.
  const slim = markLatest(
    await db.quote.findMany({
      where: { ownerId: owner.id },
      select: { id: true, number: true, revision: true, sentDate: true, followedUpAt: true, status: { select: { key: true } } },
    }),
  );
  const due = new Map(
    slim
      .filter((q) => q.isLatest && WAITING.includes(q.status.key))
      .map((q) => {
        const since = q.followedUpAt && q.followedUpAt > q.sentDate ? q.followedUpAt : q.sentDate;
        return [q.id, { waitingDays: daysBetween(since, today), sinceFollowUp: since === q.followedUpAt }] as const;
      })
      .filter(([, d]) => d.waitingDays >= period),
  );
  if (due.size === 0) return [];
  const quotes = await db.quote.findMany({
    where: { id: { in: [...due.keys()] } },
    include: { status: true, company: true, lead: { include: { contact: true } } },
  });
  return quotes
    .map((q) => ({ ...q, ...due.get(q.id)! }))
    .sort((a, b) => b.waitingDays - a.waitingDays);
}

/** The owner chased the quote: mark it Follow-up and restart the clock from today. */
export async function markFollowedUp(
  actor: Pick<User, "id" | "role">,
  quoteId: string,
  today: Date = dateOnly(todayInSydney()),
) {
  const quote = await db.quote.findUnique({ where: { id: quoteId }, include: { status: true } });
  if (!quote || !canSeeQuote(actor, quote)) throw new FollowUpError("That quote is not yours.");
  if (!WAITING.includes(quote.status.key)) throw new FollowUpError("That quote already has an answer.");
  const followUp = await db.listOption.findUniqueOrThrow({
    where: { list_key: { list: LISTS.quoteStatus, key: "FOLLOW_UP" } },
  });
  return db.quote.update({ where: { id: quote.id }, data: { statusId: followUp.id, followedUpAt: today } });
}
