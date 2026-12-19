import type { TimeEntry, User } from "@prisma/client";
import { db } from "@/lib/db";
import { canManageTime, canViewTime, TimeError } from "./workers";
import { MAX_BREAK_MINUTES } from "./clock";
import { weekRange } from "./sydney";

type Actor = Pick<User, "id" | "role">;

/** Minutes worked in an entry, less its break. Open entries count nothing until clocked off. */
export function workedMinutes(entry: Pick<TimeEntry, "clockOnAt" | "clockOffAt" | "breakMinutes">): number {
  if (!entry.clockOffAt) return 0;
  const span = Math.round((entry.clockOffAt.getTime() - entry.clockOnAt.getTime()) / 60_000);
  return Math.max(0, span - entry.breakMinutes);
}

/** Every entry that started in the Sydney week from that Monday, with hours per worker. */
export async function weekTimesheet(actor: Actor, monday: string) {
  if (!canViewTime(actor)) throw new TimeError("You cannot see timesheets.");
  const { from, to } = weekRange(monday);
  const entries = await db.timeEntry.findMany({
    where: { clockOnAt: { gte: from, lt: to } },
    include: { worker: true, job: { include: { company: true } }, editedBy: true },
    orderBy: [{ worker: { name: "asc" } }, { clockOnAt: "asc" }],
  });
  const byWorker = new Map<string, { workerId: string; name: string; minutes: number; open: boolean }>();
  for (const e of entries) {
    const row = byWorker.get(e.workerId) ?? { workerId: e.workerId, name: e.worker.name, minutes: 0, open: false };
    row.minutes += workedMinutes(e);
    row.open ||= !e.clockOffAt;
    byWorker.set(e.workerId, row);
  }
  return { entries, totals: [...byWorker.values()] };
}

/** Total minutes logged against a job, for people who can see timesheets. */
export async function minutesOnJob(jobId: string): Promise<number> {
  const entries = await db.timeEntry.findMany({ where: { jobId, clockOffAt: { not: null } } });
  return entries.reduce((sum, e) => sum + workedMinutes(e), 0);
}

export function getEntryFor(actor: Actor, id: string) {
  if (!canManageTime(actor)) return null;
  return db.timeEntry.findUnique({ where: { id }, include: { worker: true, job: true } });
}

export type Correction = { jobId: string; clockOnAt: Date; clockOffAt: Date | null; breakMinutes: number };

/** The office fixes an entry (a forgotten clock-off, the wrong job). Records who changed it. */
export async function correctEntry(actor: Actor, entryId: string, input: Correction, now = new Date()): Promise<TimeEntry> {
  if (!canManageTime(actor)) throw new TimeError("You cannot correct time.");
  const entry = await db.timeEntry.findUnique({ where: { id: entryId } });
  if (!entry) throw new TimeError("That time entry no longer exists.");
  const { jobId, clockOnAt, clockOffAt, breakMinutes } = input;
  if (!(await db.job.findUnique({ where: { id: jobId } }))) throw new TimeError("Choose a job.");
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
    const other = await db.timeEntry.findFirst({
      where: { workerId: entry.workerId, clockOffAt: null, id: { not: entry.id } },
    });
    if (other) throw new TimeError("This worker is already clocked on elsewhere. Enter a clock-off time.");
  }
  return db.timeEntry.update({
    where: { id: entry.id },
    data: { jobId, clockOnAt, clockOffAt, breakMinutes, editedById: actor.id, editedAt: now },
  });
}
