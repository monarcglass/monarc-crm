import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { canSeeQuote, visibleQuotes } from "./access";
import { compareRevisions, markLatest, nextRevision } from "./revisions";

type Actor = Pick<User, "id" | "role">;

/**
 * Quotes under a company that the actor may see, each marked as latest or
 * superseded. Grouped by quote number (most recently sent first), newest revision first.
 */
export async function quotesForCompany(actor: Actor, companyId: string) {
  const rows = markLatest(
    await db.quote.findMany({
      where: { companyId, ...visibleQuotes(actor) },
      include: { status: true, documents: { orderBy: { createdAt: "desc" }, take: 1 } },
    }),
  );
  const lastSent = new Map<string, number>();
  for (const q of rows) lastSent.set(q.number, Math.max(lastSent.get(q.number) ?? 0, q.sentDate.getTime()));
  return rows.sort(
    (a, b) =>
      lastSent.get(b.number)! - lastSent.get(a.number)! ||
      a.number.localeCompare(b.number) ||
      compareRevisions(b.revision, a.revision),
  );
}

/** Totals for a builder's page. Only the latest revision of each quote counts. */
export async function companyQuoteTotals(actor: Actor, companyId: string) {
  const latest = (await quotesForCompany(actor, companyId)).filter((q) => q.isLatest);
  return {
    quoteCount: latest.length,
    totalQuotedCents: latest.reduce((sum, q) => sum + q.valueCents, 0),
  };
}

/** What a new revision of this quote starts from, or null if not allowed. */
export async function revisionStart(actor: Actor, quoteId: string) {
  const quote = await db.quote.findUnique({ where: { id: quoteId }, include: { company: true } });
  if (!quote || !canSeeQuote(actor, quote)) return null;
  const all = await db.quote.findMany({ where: { number: quote.number }, select: { revision: true } });
  const latest = all.map((q) => q.revision).sort(compareRevisions).at(-1)!;
  return {
    number: quote.number,
    revision: nextRevision(latest),
    previousRevision: latest,
    companyId: quote.companyId,
    companyName: quote.company.name,
    leadId: quote.leadId,
    v6Reference: quote.v6Reference,
  };
}
