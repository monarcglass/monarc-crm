import { Prisma, type TimeEntry, type User } from "@prisma/client";
import { db } from "@/lib/db";
import { can, ROLE_LABELS } from "@/modules/auth/permissions";
import { ddmmyyyy, decimalHours, formatClock, sydneyDate, sydneyToUtc, addDays, weekDates } from "./time";

export class TimeError extends Error {}

type Actor = Pick<User, "id" | "role">;

/** Shifts longer than this are flagged so a manager can check for a missed clock-off. */
export const LONG_SHIFT_MINUTES = 12 * 60;
/** No single shift may be longer than a day. */
const MAX_SHIFT_MINUTES = 24 * 60;

export const canClock = (actor: Actor) => can(actor.role, "time.clock") || can(actor.role, "time.all");
export const canSeeAllHours = (actor: Actor) => can(actor.role, "time.all");

/** Whole minutes worked on a shift; an open shift counts up to now. */
export function shiftMinutes(entry: Pick<TimeEntry, "clockOn" | "clockOff">, now: Date = new Date()): number {
  const end = entry.clockOff ?? now;
  return Math.max(0, Math.floor((end.getTime() - entry.clockOn.getTime()) / 60_000));
}

const isOpenShiftClash = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** The person's shift that is still open (clocked on, not off), if any. */
export function openShift(userId: string) {
  return db.timeEntry.findFirst({ where: { userId, clockOff: null } });
}

export async function clockOn(actor: Actor, now: Date = new Date()): Promise<TimeEntry> {
  if (!canClock(actor)) throw new TimeError("Your role cannot clock on.");
  try {
    return await db.timeEntry.create({ data: { userId: actor.id, clockOn: now } });
  } catch (e) {
    if (isOpenShiftClash(e)) throw new TimeError("You are already clocked on.");
    throw e;
  }
}

export async function clockOff(actor: Actor, now: Date = new Date()): Promise<TimeEntry> {
  if (!canClock(actor)) throw new TimeError("Your role cannot clock off.");
  const open = await openShift(actor.id);
  if (!open) throw new TimeError("You are not clocked on.");
  if (now < open.clockOn) throw new TimeError("Clock-off cannot be before clock-on.");
  // Only close it if it is still open, so a double tap never moves the time.
  const { count } = await db.timeEntry.updateMany({ where: { id: open.id, clockOff: null }, data: { clockOff: now } });
  if (count === 0) throw new TimeError("You are not clocked on.");
  return db.timeEntry.findUniqueOrThrow({ where: { id: open.id } });
}

/** The instants a Sydney week (Monday to the next Monday) starts and ends. */
export function weekRange(monday: string) {
  return { from: sydneyToUtc(monday, "00:00"), to: sydneyToUtc(addDays(monday, 7), "00:00") };
}

function canSeeHoursOf(actor: Actor, userId: string) {
  return canSeeAllHours(actor) || (userId === actor.id && canClock(actor));
}

/** One person's shifts in a week, oldest first. Shifts belong to the Sydney day they started. */
export async function shiftsForWeek(actor: Actor, userId: string, monday: string, now: Date = new Date()) {
  if (!canSeeHoursOf(actor, userId)) return null;
  const { from, to } = weekRange(monday);
  const entries = await db.timeEntry.findMany({
    where: { userId, clockOn: { gte: from, lt: to } },
    include: { editedBy: { select: { name: true } } },
    orderBy: { clockOn: "asc" },
  });
  const shifts = entries.map((e) => {
    const minutes = shiftMinutes(e, now);
    return { ...e, day: sydneyDate(e.clockOn), minutes, long: minutes > LONG_SHIFT_MINUTES };
  });
  return { shifts, totalMinutes: shifts.reduce((n, s) => n + s.minutes, 0) };
}

/** Everyone's hours for a week: minutes per day (Monday first) and the week's total. */
export async function teamWeek(actor: Actor, monday: string, now: Date = new Date()) {
  if (!canSeeAllHours(actor)) return null;
  const { from, to } = weekRange(monday);
  const [users, entries] = await Promise.all([
    db.user.findMany({ orderBy: { name: "asc" } }),
    db.timeEntry.findMany({ where: { clockOn: { gte: from, lt: to } } }),
  ]);
  const dates = weekDates(monday);
  return users
    .map((u) => {
      const mine = entries.filter((e) => e.userId === u.id);
      const days = dates.map((d) =>
        mine.filter((e) => sydneyDate(e.clockOn) === d).reduce((n, e) => n + shiftMinutes(e, now), 0),
      );
      return {
        user: { id: u.id, name: u.name, role: u.role },
        days,
        totalMinutes: days.reduce((a, b) => a + b, 0),
        clockedOn: mine.some((e) => !e.clockOff),
        needsCheck: mine.some((e) => shiftMinutes(e, now) > LONG_SHIFT_MINUTES),
        active: u.active,
      };
    })
    // Former staff only show for weeks they worked.
    .filter((r) => r.active || r.totalMinutes > 0 || r.clockedOn);
}

export type ShiftInput = { clockOn: Date; clockOff: Date | null };

function checkShift(input: ShiftInput, now: Date) {
  if (Number.isNaN(input.clockOn.getTime())) throw new TimeError("Enter the clock-on date and time.");
  if (input.clockOn > now) throw new TimeError("Clock-on cannot be in the future.");
  if (!input.clockOff) return;
  if (Number.isNaN(input.clockOff.getTime())) throw new TimeError("Enter a valid clock-off time.");
  if (input.clockOff > now) throw new TimeError("Clock-off cannot be in the future.");
  if (input.clockOff <= input.clockOn) throw new TimeError("Clock-off must be after clock-on.");
  if (shiftMinutes(input) > MAX_SHIFT_MINUTES) throw new TimeError("A shift cannot be longer than 24 hours.");
}

/** A manager adds a shift someone forgot to clock. Leaving clock-off empty clocks them on now. */
export async function addShift(actor: Actor, userId: string, input: ShiftInput, now: Date = new Date()) {
  if (!canSeeAllHours(actor)) throw new TimeError("You cannot add shifts for other people.");
  const person = await db.user.findUnique({ where: { id: userId } });
  if (!person) throw new TimeError("Choose who the shift is for.");
  checkShift(input, now);
  try {
    return await db.timeEntry.create({
      data: { userId, clockOn: input.clockOn, clockOff: input.clockOff, editedById: actor.id, editedAt: now },
    });
  } catch (e) {
    if (isOpenShiftClash(e)) throw new TimeError(`${person.name} is already clocked on. Add a clock-off time.`);
    throw e;
  }
}

/** A manager corrects a shift's times, e.g. a forgotten clock-off. */
export async function updateShift(actor: Actor, entryId: string, input: ShiftInput, now: Date = new Date()) {
  if (!canSeeAllHours(actor)) throw new TimeError("You cannot change shifts.");
  const entry = await db.timeEntry.findUnique({ where: { id: entryId } });
  if (!entry) throw new TimeError("That shift no longer exists.");
  // A finished shift cannot be reopened, so the one-open-shift rule always holds.
  if (entry.clockOff && !input.clockOff) throw new TimeError("Enter the clock-off time.");
  checkShift(input, now);
  return db.timeEntry.update({
    where: { id: entryId },
    data: { clockOn: input.clockOn, clockOff: input.clockOff, editedById: actor.id, editedAt: now },
  });
}

/** A manager removes a shift logged by mistake. */
export async function deleteShift(actor: Actor, entryId: string) {
  if (!canSeeAllHours(actor)) throw new TimeError("You cannot remove shifts.");
  const { count } = await db.timeEntry.deleteMany({ where: { id: entryId } });
  if (count === 0) throw new TimeError("That shift no longer exists.");
}

export async function getShiftFor(actor: Actor, entryId: string) {
  if (!canSeeAllHours(actor)) return null;
  return db.timeEntry.findUnique({ where: { id: entryId }, include: { user: { select: { id: true, name: true } } } });
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** The week's shifts as CSV for payroll: one row per shift, hours in decimals. Open shifts have no hours yet. */
export async function weekCsv(actor: Actor, monday: string): Promise<string | null> {
  if (!canSeeAllHours(actor)) return null;
  const { from, to } = weekRange(monday);
  const entries = await db.timeEntry.findMany({
    where: { clockOn: { gte: from, lt: to } },
    include: { user: true },
    orderBy: [{ user: { name: "asc" } }, { clockOn: "asc" }],
  });
  const rows = [["Name", "Role", "Date", "Clock on", "Clock off", "Hours", "Note"]];
  for (const e of entries) {
    rows.push([
      e.user.name,
      ROLE_LABELS[e.user.role],
      ddmmyyyy(sydneyDate(e.clockOn)),
      formatClock(e.clockOn),
      e.clockOff ? formatClock(e.clockOff) : "",
      e.clockOff ? decimalHours(shiftMinutes(e)) : "",
      [!e.clockOff && "Still clocked on", e.clockOff && sydneyDate(e.clockOff) !== sydneyDate(e.clockOn) && `Clocked off ${ddmmyyyy(sydneyDate(e.clockOff))}`, e.editedById && "Corrected by manager"]
        .filter(Boolean).join("; "),
    ]);
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
