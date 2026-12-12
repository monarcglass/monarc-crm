import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { canSeeQuote, visibleQuotes } from "./access";
import { compareRevisions, markLatest, nextRevision } from "./revisions";
import { LISTS, listOptions } from "@/modules/lists/service";

type Actor = Pick<User, "id" | "role">;

/**
 * Quotes under a company that the actor may see, each marked as latest or
 * superseded. Grouped by quote number (most recently sent first), newest revision first.
 */
export async function quotesForCompany(actor: Actor, companyId: string) {
  const rows = markLatest(
    await db.quote.findMany({
      where: { companyId, ...visibleQuotes(actor) },
      include: {
        status: true,
        documents: { orderBy: { createdAt: "desc" }, take: 1 },
        job: { select: { id: true, number: true } },
      },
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

export type QuoteTotals = {
  quoted: { count: number; cents: number };
  won: { count: number; cents: number }; // latest revision Accepted
  lost: { count: number; cents: number }; // latest revision Declined
  open: { count: number; cents: number }; // Draft, Sent or Follow-up
  winRateByCount: number | null; // won / (won + lost); null until something is decided
  winRateByValue: number | null;
};

/** Totals from quote rows. Only the latest revision of each quote counts. */
export function totalsOf(quotes: { isLatest: boolean; valueCents: number; status: { key: string } }[]): QuoteTotals {
  const latest = quotes.filter((q) => q.isLatest);
  const sum = (rows: typeof latest) => ({ count: rows.length, cents: rows.reduce((n, q) => n + q.valueCents, 0) });
  const won = sum(latest.filter((q) => q.status.key === "ACCEPTED"));
  const lost = sum(latest.filter((q) => q.status.key === "DECLINED"));
  const decidedCount = won.count + lost.count;
  const decidedCents = won.cents + lost.cents;
  return {
    quoted: sum(latest),
    won,
    lost,
    open: sum(latest.filter((q) => q.status.key !== "ACCEPTED" && q.status.key !== "DECLINED")),
    winRateByCount: decidedCount ? won.count / decidedCount : null,
    winRateByValue: decidedCents ? won.cents / decidedCents : null,
  };
}

/** Totals for a builder's page. Only the latest revision of each quote counts. */
export async function companyQuoteTotals(actor: Actor, companyId: string): Promise<QuoteTotals> {
  return totalsOf(await quotesForCompany(actor, companyId));
}

/**
 * A builder's quotes grouped by the status of each quote's latest revision,
 * in the status list's order. Superseded revisions sit under their quote.
 */
export async function companyQuotesByStatus(actor: Actor, companyId: string) {
  const [statuses, quotes] = await Promise.all([
    listOptions(LISTS.quoteStatus),
    quotesForCompany(actor, companyId),
  ]);
  const statusOfNumber = new Map(quotes.filter((q) => q.isLatest).map((q) => [q.number, q.status.key]));
  const groups = statuses
    .map((status) => {
      const rows = quotes.filter((q) => statusOfNumber.get(q.number) === status.key);
      return { status, rows, totals: totalsOf(rows) };
    })
    .filter((g) => g.rows.length > 0);
  return { groups, totals: totalsOf(quotes) };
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
