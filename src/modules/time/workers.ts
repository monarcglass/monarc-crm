import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { User, Worker } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";
import { parseAudToCents } from "@/lib/money";

// Workers clock on from a personal link plus a 4-digit PIN, with no CRM login.
// Only a hash of the link's secret is stored: the office sees a link once, when it is made.

export class TimeError extends Error {}

type Actor = Pick<User, "id" | "role">;

export const canViewTime = (actor: Pick<User, "role">) => can(actor.role, "time.view");
export const canManageTime = (actor: Pick<User, "role">) => can(actor.role, "time.manage");
/** Pay rates and labour cost: the director only. */
export const canManagePay = (actor: Pick<User, "role">) => can(actor.role, "pay.manage");

export const MAX_PAY_RATE_CENTS = 50_000; // $500 an hour
export const MAX_ON_COST_BASIS_POINTS = 10_000; // 100%

/** Reads "35", "17.5" or "35%" as hundredths of a percent (3500). Blank means none set. */
export function parseOnCost(input: string): number | null {
  const s = input.replace(/[%\s]/g, "");
  if (!s) return null;
  const bp = /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
  if (Number.isNaN(bp) || bp > MAX_ON_COST_BASIS_POINTS) {
    throw new TimeError("Enter the on-cost as a percentage from 0 to 100, e.g. 35.");
  }
  return bp;
}

/** 3500 → "35%", 1750 → "17.5%". */
export function formatOnCost(bp: number): string {
  return `${Number((bp / 100).toFixed(2))}%`;
}

/** What an hour really costs: the rate plus its on-cost, in cents. */
export function allInRateCents(payRateCents: number, onCostBasisPoints: number | null): number {
  return Math.round(payRateCents * (1 + (onCostBasisPoints ?? 0) / 10_000));
}

/** Reads "45", "45.50" or "$45.50" (per hour) as cents. Blank means no rate. */
export function parsePayRate(input: string): number | null {
  const cents = parseAudToCents(input);
  if (cents === null) return null;
  if (Number.isNaN(cents) || cents <= 0 || cents > MAX_PAY_RATE_CENTS) {
    throw new TimeError("Enter the pay rate in dollars per hour, e.g. 45.50.");
  }
  return cents;
}

function requireManage(actor: Actor) {
  if (!canManageTime(actor)) throw new TimeError("You cannot manage workers or correct time.");
}

/** The path a worker opens on their phone. */
export const clockPath = (token: string) => `/clock/${token}`;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newToken() {
  const token = randomBytes(24).toString("base64url"); // 32 characters, 192 bits
  return { token, linkTokenHash: hashToken(token) };
}

const TOKEN = /^[A-Za-z0-9_-]{32}$/;

function cleanPin(pin: string): string {
  const p = pin.trim();
  if (!/^\d{4}$/.test(p)) throw new TimeError("The PIN must be 4 digits.");
  return p;
}

const hashPin = (pin: string) => bcrypt.hash(cleanPin(pin), 10);

export async function addWorker(
  actor: Actor,
  input: { name: string; phone?: string | null; pin: string; payRateCents?: number | null; onCostBasisPoints?: number | null },
): Promise<{ worker: Worker; token: string }> {
  requireManage(actor);
  const payRateCents = input.payRateCents ?? null;
  const onCostBasisPoints = input.onCostBasisPoints ?? null;
  if ((payRateCents !== null || onCostBasisPoints !== null) && !canManagePay(actor)) {
    throw new TimeError("Only the director can set pay rates.");
  }
  const name = input.name.trim().slice(0, 100);
  if (!name) throw new TimeError("Enter the worker's name.");
  const phone = input.phone?.trim().slice(0, 40) || null;
  const pinHash = await hashPin(input.pin);
  const { token, linkTokenHash } = newToken();
  const worker = await db.worker.create({ data: { name, phone, pinHash, linkTokenHash, payRateCents, onCostBasisPoints } });
  return { worker, token };
}

/** Makes a fresh link for a worker. Their old link stops working straight away. */
export async function newWorkerLink(actor: Actor, workerId: string): Promise<string> {
  requireManage(actor);
  const { token, linkTokenHash } = newToken();
  await db.worker.update({ where: { id: workerId }, data: { linkTokenHash } });
  return token;
}

/** Sets a new PIN and lifts any lock from wrong guesses. */
export async function setWorkerPin(actor: Actor, workerId: string, pin: string): Promise<void> {
  requireManage(actor);
  await db.worker.update({
    where: { id: workerId },
    data: { pinHash: await hashPin(pin), failedPins: 0, lockedUntil: null },
  });
}

export type Pay = { payRateCents: number | null; onCostBasisPoints: number | null };

/**
 * Sets a worker's hourly rate and on-cost. They apply to time clocked off from now on; past
 * entries keep what they closed with, except entries that had no rate or no on-cost yet,
 * which take the new one.
 */
export async function setWorkerPay(actor: Actor, workerId: string, { payRateCents, onCostBasisPoints }: Pay): Promise<void> {
  if (!canManagePay(actor)) throw new TimeError("Only the director can change pay rates.");
  if (payRateCents !== null && (!Number.isInteger(payRateCents) || payRateCents <= 0 || payRateCents > MAX_PAY_RATE_CENTS)) {
    throw new TimeError("Enter the pay rate in dollars per hour, e.g. 45.50.");
  }
  if (onCostBasisPoints !== null &&
    (!Number.isInteger(onCostBasisPoints) || onCostBasisPoints < 0 || onCostBasisPoints > MAX_ON_COST_BASIS_POINTS)) {
    throw new TimeError("Enter the on-cost as a percentage from 0 to 100, e.g. 35.");
  }
  const closed = { workerId, clockOffAt: { not: null } };
  await db.$transaction([
    db.worker.update({ where: { id: workerId }, data: { payRateCents, onCostBasisPoints } }),
    ...(payRateCents === null ? [] : [db.timeEntry.updateMany({
      where: { ...closed, payRateCents: null }, data: { payRateCents },
    })]),
    ...(onCostBasisPoints === null ? [] : [db.timeEntry.updateMany({
      where: { ...closed, onCostBasisPoints: null }, data: { onCostBasisPoints },
    })]),
  ]);
}

/** A worker who has left can no longer clock on or off; their past time stays. */
export async function setWorkerActive(actor: Actor, workerId: string, active: boolean): Promise<void> {
  requireManage(actor);
  await db.worker.update({ where: { id: workerId }, data: { active } });
}

const openEntry = {
  timeEntries: { where: { clockOffAt: null }, include: { job: true }, take: 1 },
} as const;

export function listWorkers() {
  return db.worker.findMany({ include: openEntry, orderBy: [{ active: "desc" }, { name: "asc" }] });
}

export function getWorker(id: string) {
  return db.worker.findUnique({ where: { id }, include: openEntry });
}

/** The active worker a link belongs to, with the job they are clocked on to (if any). */
export async function workerByToken(token: string) {
  if (!TOKEN.test(token)) return null;
  const worker = await db.worker.findUnique({ where: { linkTokenHash: hashToken(token) }, include: openEntry });
  return worker?.active ? worker : null;
}

// Wrong PINs: after MAX_TRIES in a row the worker is locked out for LOCK_MINUTES.
export const MAX_TRIES = 5;
export const LOCK_MINUTES = 15;

/**
 * Checks a PIN inside a transaction that holds the worker's row lock. Never throws,
 * so the count of wrong tries is saved even when the clock action is refused.
 */
export async function checkPin(
  tx: Pick<typeof db, "worker">,
  worker: Pick<Worker, "id" | "pinHash" | "failedPins" | "lockedUntil">,
  pin: string,
  now: Date,
): Promise<string | null> {
  if (worker.lockedUntil && worker.lockedUntil > now) {
    const mins = Math.ceil((worker.lockedUntil.getTime() - now.getTime()) / 60_000);
    return `Too many wrong PINs. Try again in ${mins} minute${mins === 1 ? "" : "s"}, or ask the office.`;
  }
  if (await bcrypt.compare(pin.trim(), worker.pinHash)) {
    if (worker.failedPins || worker.lockedUntil) {
      await tx.worker.update({ where: { id: worker.id }, data: { failedPins: 0, lockedUntil: null } });
    }
    return null;
  }
  const failedPins = worker.failedPins + 1;
  if (failedPins >= MAX_TRIES) {
    await tx.worker.update({
      where: { id: worker.id },
      data: { failedPins: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) },
    });
    return `Wrong PIN. Clocking is locked for ${LOCK_MINUTES} minutes.`;
  }
  await tx.worker.update({ where: { id: worker.id }, data: { failedPins } });
  return "Wrong PIN. Nothing was recorded.";
}
