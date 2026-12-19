import { Prisma, type Job, type User } from "@prisma/client";
import { db } from "@/lib/db";
import { dateOnly, todayInSydney } from "@/lib/format";
import { LISTS } from "@/modules/lists/service";
import { canLogQuotes, canSeeQuote } from "@/modules/quotes/access";
import { compareRevisions } from "@/modules/quotes/revisions";
import { jobNumberFormat, nextNumber } from "./numbering";
import { sendInvoice } from "@/modules/accounting/invoices";

export class ConvertError extends Error {}

type Actor = Pick<User, "id" | "role">;

const option = (tx: Prisma.TransactionClient, list: string, key: string) =>
  tx.listOption.findUniqueOrThrow({ where: { list_key: { list, key } } });

/** Loads a quote the actor may act on, and checks it is the latest revision. */
async function latestQuoteFor(actor: Actor, quoteId: string) {
  const quote = await db.quote.findUnique({ where: { id: quoteId }, include: { status: true } });
  if (!quote || !canLogQuotes(actor) || !canSeeQuote(actor, quote)) throw new ConvertError("That quote is not yours.");
  const revisions = await db.quote.findMany({ where: { number: quote.number }, include: { job: true } });
  const latest = revisions.map((q) => q.revision).sort(compareRevisions).at(-1);
  if (quote.revision !== latest) throw new ConvertError(`Rev ${quote.revision} is superseded by Rev ${latest}.`);
  const job = revisions.find((q) => q.job)?.job ?? null;
  return { quote, job };
}

export type DepositInput = { depositCents: number; depositReceivedOn: Date; projectManagerId: string };

/**
 * Marks the quote Accepted and, with the deposit recorded, creates its job:
 * linked to the builder, carrying the quote's number (via the quote), value and PDF.
 * The lead, if any, moves to Won and its contact is put on the job. All or nothing.
 * A deposit invoice is recorded with the job and then sent to the accounting
 * system; if that send fails the job still stands and the invoice can be resent.
 */
export async function acceptQuoteAndCreateJob(
  actor: Actor,
  quoteId: string,
  input: DepositInput,
  today: Date = dateOnly(todayInSydney()),
): Promise<Job> {
  const { quote, job: existing } = await latestQuoteFor(actor, quoteId);
  if (existing) throw new ConvertError(`Quote ${quote.number} is already job ${existing.number}.`);
  if (quote.status.key === "DECLINED") throw new ConvertError("That quote was declined.");
  if (!Number.isInteger(input.depositCents) || input.depositCents <= 0) {
    throw new ConvertError("Enter the deposit received, in dollars.");
  }
  if (input.depositCents > Math.round(quote.valueCents * 1.1)) {
    throw new ConvertError("The deposit is more than the quote value including GST.");
  }
  if (!(input.depositReceivedOn instanceof Date) || Number.isNaN(input.depositReceivedOn.getTime())) {
    throw new ConvertError("Enter the date the deposit was received.");
  }
  if (input.depositReceivedOn > today) throw new ConvertError("The deposit date cannot be in the future.");
  const pm = input.projectManagerId ? await db.user.findUnique({ where: { id: input.projectManagerId } }) : null;
  if (!pm?.active || !["PROJECT_MANAGER", "DIRECTOR"].includes(pm.role)) {
    throw new ConvertError("Choose the project manager.");
  }
  const pmId = pm.id;

  const format = await jobNumberFormat();
  const year = Number(todayInSydney().slice(0, 4));

  // Two people converting at once could pick the same number; retry on a clash.
  const job = await createWithRetry();
  const invoice = await db.invoice.findFirst({ where: { jobId: job.id, kind: "DEPOSIT" } });
  if (invoice) {
    await sendInvoice(invoice.id).catch((e) => console.error("Deposit invoice not sent", e));
  }
  return job;

  async function createWithRetry(): Promise<Job> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await db.$transaction(async (tx) => {
          const accepted = await option(tx, LISTS.quoteStatus, "ACCEPTED");
          const firstStage = await option(tx, LISTS.jobStage, "DEPOSIT_RECEIVED");
          await tx.quote.update({ where: { id: quote.id }, data: { statusId: accepted.id } });
          let leadContactId: string | null = null;
          if (quote.leadId) {
            const won = await option(tx, LISTS.leadStage, "WON");
            const lead = await tx.lead.update({ where: { id: quote.leadId }, data: { stageId: won.id, lostReasonId: null } });
            leadContactId = lead.contactId;
          }
          const used = await tx.job.findMany({ select: { number: true } });
          return tx.job.create({
            data: {
              number: nextNumber(format, year, used.map((j) => j.number)),
              companyId: quote.companyId,
              quoteId: quote.id,
              contractValueCents: quote.valueCents,
              projectManagerId: pmId,
              stageId: firstStage.id,
              depositCents: input.depositCents,
              depositReceivedOn: input.depositReceivedOn,
              invoices: {
                create: { kind: "DEPOSIT", amountCents: input.depositCents, issuedOn: input.depositReceivedOn },
              },
              // The person who made the enquiry starts on the job, so it shows in their history.
              contacts: leadContactId ? { create: { contactId: leadContactId } } : undefined,
            },
          });
        });
      } catch (e) {
        const clash = e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
        if (!clash) throw e;
        // The clash may be on the quote, not the number: someone else just made this job.
        const made = await db.job.findUnique({ where: { quoteId: quote.id } });
        if (made) throw new ConvertError(`Quote ${quote.number} is already job ${made.number}.`);
        if (attempt >= 3) throw e;
      }
    }
  }
}

/** Marks the latest revision Declined. */
export async function declineQuote(actor: Actor, quoteId: string) {
  const { quote, job } = await latestQuoteFor(actor, quoteId);
  if (job) throw new ConvertError(`Quote ${quote.number} is already job ${job.number}.`);
  const declined = await db.listOption.findUniqueOrThrow({
    where: { list_key: { list: LISTS.quoteStatus, key: "DECLINED" } },
  });
  return db.quote.update({ where: { id: quote.id }, data: { statusId: declined.id } });
}

/** What the accept page shows, or null if the actor cannot act on it. */
export async function acceptStart(actor: Actor, quoteId: string) {
  try {
    const { quote, job } = await latestQuoteFor(actor, quoteId);
    const full = await db.quote.findUniqueOrThrow({
      where: { id: quote.id },
      include: { company: true, status: true, documents: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    return { quote: full, job };
  } catch (e) {
    if (e instanceof ConvertError) return null;
    throw e;
  }
}
