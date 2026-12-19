import type { Prisma, TimeEntry, User } from "@prisma/client";
import { db } from "@/lib/db";
import { canManagePay, canManageTime, canViewTime, TimeError } from "./workers";
import { MAX_BREAK_MINUTES } from "./clock";
import { weekRange } from "./sydney";

type Actor = Pick<User, "id" | "role">;

/** Minutes worked in an entry, less its break. Open entries count nothing until clocked off. */
export function workedMinutes(entry: Pick<TimeEntry, "clockOnAt" | "clockOffAt" | "breakMinutes">): number {
  if (!entry.clockOffAt) return 0;
  const span = Math.round((entry.clockOffAt.getTime() - entry.clockOnAt.getTime()) / 60_000);
  return Math.max(0, span - entry.breakMinutes);
}

/**
 * Labour cost of a closed entry, in cents: hours × rate × (1 + on-cost), at the rate and
 * on-cost it closed with. Null if it has no rate; no on-cost counts as 0%.
 */
export function entryCostCents(
  entry: Pick<TimeEntry, "clockOnAt" | "clockOffAt" | "breakMinutes" | "payRateCents" | "onCostBasisPoints">,
): number | null {
  if (!entry.clockOffAt || entry.payRateCents === null) return null;
  const perHour = entry.payRateCents * (1 + (entry.onCostBasisPoints ?? 0) / 10_000);
  return Math.round((workedMinutes(entry) * perHour) / 60);
}

/**
 * Every entry that started in the Sydney week from that Monday, with hours per worker.
 * Costs are only worked out for the director; everyone else gets null, never the rate.
 */
export async function weekTimesheet(actor: Actor, monday: string) {
  if (!canViewTime(actor)) throw new TimeError("You cannot see timesheets.");
  const showPay = canManagePay(actor);
  const { from, to } = weekRange(monday);
  const rows = await db.timeEntry.findMany({
    where: { clockOnAt: { gte: from, lt: to } },
    include: {
      worker: { select: { name: true } },
      job: { select: { number: true, company: { select: { name: true } } } },
      editedBy: { select: { name: true } },
    },
    orderBy: [{ worker: { name: "asc" } }, { clockOnAt: "asc" }],
  });
  const entries = rows.map(({ payRateCents, onCostBasisPoints, ...e }) => ({
    ...e,
    costCents: showPay ? entryCostCents({ ...e, payRateCents, onCostBasisPoints }) : null,
  }));
  type Total = { workerId: string; name: string; minutes: number; open: boolean; costCents: number | null; unpriced: boolean };
  const byWorker = new Map<string, Total>();
  for (const e of entries) {
    const row = byWorker.get(e.workerId) ??
      { workerId: e.workerId, name: e.worker.name, minutes: 0, open: false, costCents: showPay ? 0 : null, unpriced: false };
    row.minutes += workedMinutes(e);
    row.open ||= !e.clockOffAt;
    if (showPay && e.clockOffAt) {
      if (e.costCents === null) row.unpriced = true;
      else row.costCents! += e.costCents;
    }
    byWorker.set(e.workerId, row);
  }
  return { entries, totals: [...byWorker.values()], showPay };
}

/** A job's closed entries, with only the fields hours and cost are worked out from. */
function closedEntriesOnJob(jobId: string) {
  return db.timeEntry.findMany({
    where: { jobId, clockOffAt: { not: null } },
    select: { clockOnAt: true, clockOffAt: true, breakMinutes: true, payRateCents: true, onCostBasisPoints: true },
  });
}
type ClosedEntry = Awaited<ReturnType<typeof closedEntriesOnJob>>[number];

const totalMinutes = (entries: ClosedEntry[]) => entries.reduce((sum, e) => sum + workedMinutes(e), 0);

function labourCost(entries: ClosedEntry[]) {
  let costCents = 0, unpricedMinutes = 0;
  for (const e of entries) {
    const cost = entryCostCents(e);
    if (cost === null) unpricedMinutes += workedMinutes(e);
    else costCents += cost;
  }
  return { costCents, unpricedMinutes };
}

/**
 * What the job page shows, from one read: minutes logged (for people who can see
 * timesheets) and labour cost (for the director); null for whatever the actor may not see.
 */
export async function timeOnJob(actor: Actor, jobId: string) {
  const showPay = canManagePay(actor);
  if (!canViewTime(actor) && !showPay) return { minutes: null, labour: null };
  const entries = await closedEntriesOnJob(jobId);
  return {
    minutes: canViewTime(actor) ? totalMinutes(entries) : null,
    labour: showPay ? labourCost(entries) : null,
  };
}

/** Labour cost on a job for the director: cost of priced time, and minutes with no rate. */
export async function labourCostOnJob(actor: Actor, jobId: string) {
  return canManagePay(actor) ? labourCost(await closedEntriesOnJob(jobId)) : null;
}

/** Total minutes logged against a job, for people who can see timesheets. */
export async function minutesOnJob(jobId: string): Promise<number> {
  return totalMinutes(await closedEntriesOnJob(jobId));
}

export function getEntryFor(actor: Actor, id: string) {
  if (!canManageTime(actor)) return null;
  return db.timeEntry.findUnique({ where: { id }, include: { worker: true, job: true } });
}

export type Correction = {
  jobId: string;
  clockOnAt: Date;
  clockOffAt: Date | null;
  breakMinutes: number;
  /** The entry was still open when the correction form was loaded. */
  wasOpen?: boolean;
};

/**
 * The office fixes an entry (a forgotten clock-off, the wrong job). Records who changed it.
 * Takes the same worker lock as clocking on and off, so a correction and a tap on site
 * cannot overwrite each other.
 */
export async function correctEntry(actor: Actor, entryId: string, input: Correction, now = new Date()): Promise<TimeEntry> {
  if (!canManageTime(actor)) throw new TimeError("You cannot correct time.");
  const found = await db.timeEntry.findUnique({ where: { id: entryId }, select: { workerId: true } });
  if (!found) throw new TimeError("That time entry no longer exists.");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Worker" WHERE id = ${found.workerId} FOR UPDATE`;
    const entry = await tx.timeEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new TimeError("That time entry no longer exists.");
    if (input.wasOpen && entry.clockOffAt) {
      throw new TimeError("They have since clocked off. Reload and check the times.");
    }
    return applyCorrection(tx, actor, entry, input, now);
  });
}

async function applyCorrection(
  tx: Prisma.TransactionClient, actor: Actor, entry: TimeEntry, input: Correction, now: Date,
): Promise<TimeEntry> {
  const { jobId, clockOnAt, clockOffAt, breakMinutes } = input;
  if (!(await tx.job.findUnique({ where: { id: jobId } }))) throw new TimeError("Choose a job.");
  if (clockOnAt > now || (clockOffAt && clockOffAt > now)) throw new TimeError("Times cannot be in the future.");
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > MAX_BREAK_MINUTES) {
    throw new TimeError(`The break must be 0 to ${MAX_BREAK_MINUTES} minutes.`);
  }
  if (clockOffAt) {
    if (clockOffAt <= clockOnAt) throw new TimeError("Clock off must be after clock on.");
    if (breakMinutes > 0 && breakMinutes >= (clockOffAt.getTime() - clockOnAt.getTime()) / 60_000) {
      throw new TimeError("The break is longer than the time clocked on.");
    }
  } else {
    const other = await tx.timeEntry.findFirst({
      where: { workerId: entry.workerId, clockOffAt: null, id: { not: entry.id } },
    });
    if (other) throw new TimeError("This worker is already clocked on elsewhere. Enter a clock-off time.");
  }
  // A corrected entry keeps the rate and on-cost it closed with; anything missing on a
  // closed entry takes the worker's current one.
  let payRateCents = clockOffAt ? entry.payRateCents : null;
  let onCostBasisPoints = clockOffAt ? entry.onCostBasisPoints : null;
  if (clockOffAt && (payRateCents === null || onCostBasisPoints === null)) {
    const worker = await tx.worker.findUniqueOrThrow({ where: { id: entry.workerId } });
    payRateCents ??= worker.payRateCents;
    onCostBasisPoints ??= worker.onCostBasisPoints;
  }
  return tx.timeEntry.update({
    where: { id: entry.id },
    data: { jobId, clockOnAt, clockOffAt, breakMinutes, payRateCents, onCostBasisPoints, editedById: actor.id, editedAt: now },
  });
}
