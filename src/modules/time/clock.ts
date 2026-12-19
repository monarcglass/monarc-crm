import type { Prisma, TimeEntry, Worker } from "@prisma/client";
import { db } from "@/lib/db";
import { checkPin, hashToken, TimeError, workerByToken } from "./workers";

// What a worker does from their phone link. Times always come from the server clock.

export const MAX_BREAK_MINUTES = 600;

/** Jobs a worker can clock on to: every job that is not Closed, with its site address if known. */
export async function openJobsForClock() {
  const jobs = await db.job.findMany({
    where: { stage: { key: { not: "CLOSED" } } },
    select: {
      id: true,
      number: true,
      company: { select: { name: true } },
      quote: { select: { lead: { select: { sites: { select: { address: true }, orderBy: { createdAt: "asc" }, take: 1 } } } } },
    },
    orderBy: { number: "asc" },
  });
  return jobs.map((j) => ({
    id: j.id,
    number: j.number,
    builder: j.company.name,
    address: j.quote.lead?.sites[0]?.address ?? null,
  }));
}

/**
 * Runs a clock action for the worker the link belongs to, once their PIN is right.
 * The worker's row is locked so two taps at once cannot open two entries.
 */
async function withWorker<T>(
  token: string,
  pin: string,
  now: Date,
  act: (tx: Prisma.TransactionClient, worker: Worker) => Promise<T>,
): Promise<T> {
  const found = await workerByToken(token);
  if (!found) throw new TimeError("This link no longer works. Ask the office for a new one.");
  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Worker" WHERE id = ${found.id} FOR UPDATE`;
    const worker = await tx.worker.findUniqueOrThrow({ where: { id: found.id } });
    if (!worker.active || worker.linkTokenHash !== hashToken(token)) {
      return { error: "This link no longer works. Ask the office for a new one." };
    }
    const pinError = await checkPin(tx, worker, pin, now);
    if (pinError) return { error: pinError };
    try {
      return { value: await act(tx, worker) };
    } catch (e) {
      if (e instanceof TimeError) return { error: e.message }; // keeps the PIN check's own update
      throw e;
    }
  });
  if ("error" in result) throw new TimeError(result.error);
  return result.value;
}

/** A time entry with its job's number, for the confirmation the worker sees. */
export type ClockedEntry = TimeEntry & { job: { number: string } };
const withJobNumber = { job: { select: { number: true } } } as const;

export async function clockOn(token: string, pin: string, jobId: string, now = new Date()): Promise<ClockedEntry> {
  if (!jobId) throw new TimeError("Choose the job you are working on.");
  return withWorker(token, pin, now, async (tx, { id: workerId }) => {
    const job = await tx.job.findUnique({ where: { id: jobId }, include: { stage: true } });
    if (!job || job.stage.key === "CLOSED") throw new TimeError("That job is not open for time.");
    const open = await tx.timeEntry.findFirst({ where: { workerId, clockOffAt: null } });
    if (open) throw new TimeError("You are already clocked on. Clock off first.");
    return tx.timeEntry.create({ data: { workerId, jobId, clockOnAt: now }, include: withJobNumber });
  });
}

export function parseBreakMinutes(input: string): number {
  const s = input.trim();
  if (!s) return 0;
  if (!/^\d+$/.test(s) || Number(s) > MAX_BREAK_MINUTES) {
    throw new TimeError(`Enter your break in whole minutes (0 to ${MAX_BREAK_MINUTES}).`);
  }
  return Number(s);
}

export async function clockOff(token: string, pin: string, breakMinutes: number, now = new Date()): Promise<ClockedEntry> {
  return withWorker(token, pin, now, async (tx, worker) => {
    const open = await tx.timeEntry.findFirst({ where: { workerId: worker.id, clockOffAt: null } });
    if (!open) throw new TimeError("You are not clocked on.");
    const spanMinutes = Math.round((now.getTime() - open.clockOnAt.getTime()) / 60_000);
    if (breakMinutes > 0 && breakMinutes >= spanMinutes) {
      throw new TimeError("The break is longer than the time you were clocked on.");
    }
    // The worker row is locked, so its rate and on-cost are the ones in force right now.
    const { payRateCents, onCostBasisPoints } = worker;
    return tx.timeEntry.update({
      where: { id: open.id },
      data: { clockOffAt: now, breakMinutes, payRateCents, onCostBasisPoints },
      include: withJobNumber,
    });
  });
}
