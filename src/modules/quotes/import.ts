import type { Quote, User } from "@prisma/client";
import { db } from "@/lib/db";
import { LISTS } from "@/modules/lists/service";
import { canWorkOn } from "@/modules/leads/service";
import { saveDocument } from "@/modules/files/service";
import { canLogQuotes, canSeeQuote } from "./access";
import { compareRevisions } from "./revisions";

export class QuoteError extends Error {}

/**
 * Everything needed to log one quote revision. The manual form fills this in
 * today; an automatic MS Softech V6 import will fill in the same shape later.
 */
export type QuoteImport = {
  number: string;
  revision?: string; // defaults to A
  companyId: string; // the builder or client
  valueCents: number;
  statusKey: string; // DRAFT, SENT, FOLLOW_UP, ACCEPTED, DECLINED
  sentDate: Date;
  leadId?: string | null;
  validUntil?: Date | null;
  v6Reference?: string | null;
  notes?: string | null;
  pdf?: { bytes: Uint8Array; fileName: string } | null;
};

export type ImportSource = "MANUAL" | "V6";

const text = (v: string | null | undefined, max = 2000) => (v ?? "").trim().slice(0, max) || null;

/** The one way quotes enter the CRM. */
export async function importQuote(
  actor: Pick<User, "id" | "role">,
  input: QuoteImport,
  source: ImportSource = "MANUAL",
): Promise<Quote> {
  if (!canLogQuotes(actor)) throw new QuoteError("Your role cannot log quotes.");

  const number = (input.number ?? "").trim().toUpperCase();
  if (!number) throw new QuoteError("Enter the quote number from MS Softech V6.");
  if (number.length > 40) throw new QuoteError("That quote number is too long.");
  const revision = (input.revision ?? "A").trim().toUpperCase() || "A";
  if (!/^[A-Z]{1,2}$/.test(revision)) throw new QuoteError("The revision should be a letter, e.g. A.");

  const company = input.companyId ? await db.company.findUnique({ where: { id: input.companyId } }) : null;
  if (!company) throw new QuoteError("Choose the builder or client.");
  if (!Number.isInteger(input.valueCents) || input.valueCents <= 0) {
    throw new QuoteError("Enter the quote value in dollars (ex GST).");
  }
  const status = await db.listOption.findFirst({
    where: { list: LISTS.quoteStatus, key: input.statusKey, active: true },
  });
  if (!status) throw new QuoteError("Choose the quote status.");
  if (!(input.sentDate instanceof Date) || Number.isNaN(input.sentDate.getTime())) {
    throw new QuoteError("Enter the date the quote was sent.");
  }
  if (input.validUntil && input.validUntil < input.sentDate) {
    throw new QuoteError("The validity date cannot be before the sent date.");
  }

  let leadId: string | null = null;
  if (input.leadId) {
    const lead = await db.lead.findUnique({ where: { id: input.leadId } });
    if (!lead || !canWorkOn(actor, lead)) throw new QuoteError("That lead is not yours.");
    leadId = lead.id;
  }

  if (await db.quote.findUnique({ where: { number_revision: { number, revision } } })) {
    throw new QuoteError(`Quote ${number} Rev ${revision} is already logged.`);
  }

  // A new revision of an existing quote: same builder, later letter, and the
  // person must be able to see the earlier revisions.
  const earlier = await db.quote.findMany({ where: { number } });
  if (earlier.length) {
    if (earlier.some((q) => !canSeeQuote(actor, q))) {
      throw new QuoteError(`Quote ${number} belongs to someone else.`);
    }
    if (earlier.some((q) => q.companyId !== company.id)) {
      throw new QuoteError(`Quote ${number} is under another company. A revision must stay with the same builder or client.`);
    }
    const latest = earlier.map((q) => q.revision).sort(compareRevisions).at(-1)!;
    if (compareRevisions(revision, latest) < 0) {
      throw new QuoteError(`Quote ${number} is already at Rev ${latest}. A new revision must come after it.`);
    }
  }

  const quote = await db.quote.create({
    data: {
      number,
      revision,
      companyId: company.id,
      leadId,
      valueCents: input.valueCents,
      statusId: status.id,
      sentDate: input.sentDate,
      validUntil: input.validUntil ?? null,
      v6Reference: text(input.v6Reference, 100),
      notes: text(input.notes),
      ownerId: actor.id,
      importSource: source,
    },
  });
  if (input.pdf) {
    await saveDocument({
      bytes: input.pdf.bytes,
      fileName: input.pdf.fileName,
      contentType: "application/pdf",
      ext: "pdf",
      uploadedById: actor.id,
      quoteId: quote.id,
    });
  }
  return quote;
}
