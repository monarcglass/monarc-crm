// Time tracking: workers clock on and off on site from a private link and PIN,
// without a CRM login. The director corrects time; accounts can only see it.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Job, User } from "@prisma/client";
import { db } from "@/lib/db";
import {
  addWorker, allInRateCents, formatOnCost, parseOnCost, parsePayRate, setWorkerPay, LOCK_MINUTES, MAX_TRIES, newWorkerLink, setWorkerActive, setWorkerPin, TimeError, workerByToken,
} from "@/modules/time/workers";
import { clockOff, clockOn, openJobsForClock, parseBreakMinutes } from "@/modules/time/clock";
import {
  correctEntry, entryCostCents, labourCostOnJob, minutesOnJob, weekTimesheet, workedMinutes,
} from "@/modules/time/timesheets";
import { formatHours, fromSydney, mondayOf, sydneyDate, toSydneyInput, weekRange } from "@/modules/time/sydney";
import { can, ROLES } from "@/modules/auth/permissions";
import { createTestJob, createTestUser, resetDatabase } from "../helpers/db";

const at = (local: string) => fromSydney(local)!;
const NEXT_DAY = fromSydney("2027-03-02T09:00")!; // "now" for corrections to 01/03/2027
let director: User, accounts: User, sales: User, job: Job, token: string, workerId: string;

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana", role: "DIRECTOR", password: pw }));
  ({ user: accounts } = await createTestUser(db, { email: "a@x.au", name: "Ali", role: "ACCOUNTS", password: pw }));
  ({ user: sales } = await createTestUser(db, { email: "s@x.au", name: "Sam", role: "SALES", password: pw }));
  const typeId = (await db.listOption.findUniqueOrThrow({ where: { list_key: { list: "company_type", key: "BUILDER" } } })).id;
  const apex = await db.company.create({ data: { name: "Apex Builders", typeId } });
  job = await createTestJob(db, { number: "J-2027-0001", companyId: apex.id });
  const added = await addWorker(director, { name: "Wes Worker", phone: "0400 000 000", pin: "4821" });
  token = added.token;
  workerId = added.worker.id;
});
afterAll(() => db.$disconnect());

describe("done when: a worker clocks on and off from their link and PIN, with no login", () => {
  it("records the time against the job, less the break", async () => {
    await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    const entry = await clockOff(token, "4821", 30, at("2027-03-01T15:30"));
    expect(entry).toMatchObject({ workerId, jobId: job.id, breakMinutes: 30 });
    expect(workedMinutes(entry)).toBe(480);
    expect(formatHours(workedMinutes(entry))).toBe("8.00");
    expect(await minutesOnJob(job.id)).toBe(480);
  });

  it("a wrong PIN records nothing", async () => {
    await expect(clockOn(token, "1111", job.id)).rejects.toThrow("Wrong PIN");
    expect(await db.timeEntry.count()).toBe(0);
    await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    await expect(clockOff(token, "1111", 0, at("2027-03-01T15:00"))).rejects.toThrow("Wrong PIN");
    expect((await db.timeEntry.findFirstOrThrow()).clockOffAt).toBeNull();
  });

  it("an unknown or replaced link does nothing", async () => {
    await expect(clockOn("x".repeat(32), "4821", job.id)).rejects.toThrow("no longer works");
    const fresh = await newWorkerLink(director, workerId);
    expect(await workerByToken(token)).toBeNull();
    await expect(clockOn(token, "4821", job.id)).rejects.toThrow("no longer works");
    await clockOn(fresh, "4821", job.id);
    expect(await db.timeEntry.count()).toBe(1);
  });

  it("a worker who has left cannot clock on", async () => {
    await setWorkerActive(director, workerId, false);
    await expect(clockOn(token, "4821", job.id)).rejects.toThrow("no longer works");
  });

  it("only stores a hash of the link", async () => {
    const w = await db.worker.findUniqueOrThrow({ where: { id: workerId } });
    expect(w.linkTokenHash).not.toContain(token);
    expect(w.pinHash).not.toContain("4821");
  });
});

describe("clocking rules", () => {
  it("cannot clock on twice, even with two taps at once", async () => {
    const results = await Promise.allSettled([clockOn(token, "4821", job.id), clockOn(token, "4821", job.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.timeEntry.count()).toBe(1);
  });

  it("cannot clock off when not clocked on", async () => {
    await expect(clockOff(token, "4821", 0)).rejects.toThrow("not clocked on");
  });

  it("closed jobs are not offered and cannot be clocked on to", async () => {
    const closed = await db.listOption.findUniqueOrThrow({ where: { list_key: { list: "job_stage", key: "CLOSED" } } });
    expect((await openJobsForClock()).map((j) => j.number)).toEqual(["J-2027-0001"]);
    await db.job.update({ where: { id: job.id }, data: { stageId: closed.id } });
    expect(await openJobsForClock()).toEqual([]);
    await expect(clockOn(token, "4821", job.id)).rejects.toThrow("not open");
  });

  it("a break cannot be longer than the time on", async () => {
    await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    await expect(clockOff(token, "4821", 60, at("2027-03-01T07:30"))).rejects.toThrow("break");
  });

  it("break minutes must be whole minutes up to 10 hours", () => {
    expect(parseBreakMinutes("")).toBe(0);
    expect(parseBreakMinutes(" 45 ")).toBe(45);
    for (const bad of ["-5", "1.5", "abc", "601"]) expect(() => parseBreakMinutes(bad)).toThrow(TimeError);
  });

  it(`locks the worker for ${LOCK_MINUTES} minutes after ${MAX_TRIES} wrong PINs`, async () => {
    const now = at("2027-03-01T07:00");
    for (let i = 0; i < MAX_TRIES; i++) await expect(clockOn(token, "0000", job.id, now)).rejects.toThrow("Wrong PIN");
    await expect(clockOn(token, "4821", job.id, now)).rejects.toThrow("Too many wrong PINs");
    const later = new Date(now.getTime() + LOCK_MINUTES * 60_000 + 1000);
    await clockOn(token, "4821", job.id, later);
    expect(await db.timeEntry.count()).toBe(1);
  });

  it("a new PIN from the office replaces the old one and lifts a lock", async () => {
    for (let i = 0; i < MAX_TRIES; i++) await expect(clockOn(token, "0000", job.id)).rejects.toThrow();
    await setWorkerPin(director, workerId, "9090");
    await expect(clockOn(token, "4821", job.id)).rejects.toThrow("Wrong PIN");
    await clockOn(token, "9090", job.id);
  });

  it("PINs must be 4 digits", async () => {
    for (const pin of ["123", "12345", "abcd"]) {
      await expect(addWorker(director, { name: "X", pin })).rejects.toThrow("4 digits");
    }
  });
});

describe("timesheets", () => {
  it("totals each worker's hours for the Sydney week, Monday to Sunday", async () => {
    await clockOn(token, "4821", job.id, at("2027-03-01T07:00")); // Monday
    await clockOff(token, "4821", 30, at("2027-03-01T15:30"));
    await clockOn(token, "4821", job.id, at("2027-03-07T07:00")); // Sunday
    await clockOff(token, "4821", 0, at("2027-03-07T11:00"));
    await clockOn(token, "4821", job.id, at("2027-03-08T00:30")); // next Monday, just after midnight
    await clockOff(token, "4821", 0, at("2027-03-08T01:30"));
    const week = await weekTimesheet(director, "2027-03-01");
    expect(week.entries).toHaveLength(2);
    // No pay rate set: the hours count, and the director is told some time has no cost yet.
    expect(week.totals).toEqual([{ workerId, name: "Wes Worker", minutes: 720, open: false, costCents: 0, unpriced: true }]);
  });

  it("accounts can see timesheets; sales cannot", async () => {
    await expect(weekTimesheet(accounts, "2027-03-01")).resolves.toBeTruthy();
    await expect(weekTimesheet(sales, "2027-03-01")).rejects.toThrow(TimeError);
  });

  it("the director corrects a forgotten clock-off and is recorded as the editor", async () => {
    const entry = await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    const fixed = await correctEntry(director, entry.id, {
      jobId: job.id, clockOnAt: at("2027-03-01T07:00"), clockOffAt: at("2027-03-01T15:30"), breakMinutes: 60,
    }, NEXT_DAY);
    expect(workedMinutes(fixed)).toBe(450);
    expect(fixed.editedById).toBe(director.id);
  });

  it("accounts and sales cannot correct time", async () => {
    const entry = await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    const input = { jobId: job.id, clockOnAt: at("2027-03-01T07:00"), clockOffAt: at("2027-03-01T15:00"), breakMinutes: 0 };
    for (const u of [accounts, sales]) await expect(correctEntry(u, entry.id, input, NEXT_DAY)).rejects.toThrow(TimeError);
    expect(can("ACCOUNTS", "time.manage")).toBe(false);
    expect(can("ACCOUNTS", "time.view")).toBe(true);
    expect(can("DIRECTOR", "time.manage")).toBe(true);
  });

  it("rejects corrections with clock-off before clock-on or in the future", async () => {
    const entry = await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    await expect(correctEntry(director, entry.id, {
      jobId: job.id, clockOnAt: at("2027-03-01T15:00"), clockOffAt: at("2027-03-01T07:00"), breakMinutes: 0,
    }, NEXT_DAY)).rejects.toThrow("after clock on");
    await expect(correctEntry(director, entry.id, {
      jobId: job.id, clockOnAt: at("2027-03-01T07:00"), clockOffAt: at("2027-03-02T10:00"), breakMinutes: 0,
    }, NEXT_DAY)).rejects.toThrow("future");
  });
});

describe("corrections and the clock cannot overwrite each other", () => {
  const closed = { jobId: "", clockOnAt: at("2027-03-01T07:00"), clockOffAt: at("2027-03-01T15:00"), breakMinutes: 0 };

  it("closing a forgotten clock-off costs it at the worker's current rate and on-cost", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4550, onCostBasisPoints: 3500 });
    const entry = await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    expect(entry.payRateCents).toBeNull();
    const fixed = await correctEntry(director, entry.id, { ...closed, jobId: job.id }, NEXT_DAY);
    expect(fixed).toMatchObject({ payRateCents: 4550, onCostBasisPoints: 3500 });
    expect(entryCostCents(fixed)).toBe(49_140); // 8 h × $45.50 × 1.35

    // Reopening it (they are still on site) clears the cost again.
    const reopened = await correctEntry(director, entry.id, { ...closed, jobId: job.id, clockOffAt: null }, NEXT_DAY);
    expect(reopened).toMatchObject({ clockOffAt: null, payRateCents: null, onCostBasisPoints: null });
  });

  it("a corrected entry keeps the rate it closed with", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4000, onCostBasisPoints: 0 });
    await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    const entry = await clockOff(token, "4821", 0, at("2027-03-01T15:00"));
    await setWorkerPay(director, workerId, { payRateCents: 5000, onCostBasisPoints: 2000 });
    const fixed = await correctEntry(director, entry.id, { ...closed, jobId: job.id, breakMinutes: 30 }, NEXT_DAY);
    expect(fixed).toMatchObject({ payRateCents: 4000, onCostBasisPoints: 0, breakMinutes: 30 });
  });

  it("a stale form cannot wipe a clock-off the worker made while it was open", async () => {
    const entry = await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    // The office opened the form while the entry was open; the worker then clocked off.
    await clockOff(token, "4821", 30, at("2027-03-01T15:30"));
    await expect(correctEntry(director, entry.id, {
      jobId: job.id, clockOnAt: at("2027-03-01T07:00"), clockOffAt: null, breakMinutes: 0, wasOpen: true,
    }, NEXT_DAY)).rejects.toThrow("since clocked off");
    const kept = await db.timeEntry.findUniqueOrThrow({ where: { id: entry.id } });
    expect(kept.clockOffAt).toEqual(at("2027-03-01T15:30"));
    expect(kept.breakMinutes).toBe(30);
  });

  it("an entry cannot be reopened while the worker is clocked on elsewhere", async () => {
    await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    const first = await clockOff(token, "4821", 0, at("2027-03-01T15:00"));
    await clockOn(token, "4821", job.id, at("2027-03-01T16:00"));
    await expect(correctEntry(director, first.id, { ...closed, jobId: job.id, clockOffAt: null }, NEXT_DAY))
      .rejects.toThrow("already clocked on elsewhere");
    expect(await db.timeEntry.count({ where: { clockOffAt: null } })).toBe(1);
  });

  it("a break as long as the corrected time is refused", async () => {
    const entry = await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    await expect(correctEntry(director, entry.id, {
      jobId: job.id, clockOnAt: at("2027-03-01T07:00"), clockOffAt: at("2027-03-01T08:00"), breakMinutes: 60,
    }, NEXT_DAY)).rejects.toThrow("break is longer");
  });

  it("a correction waits for a clock-on already in progress, then sees it", async () => {
    await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    const first = await clockOff(token, "4821", 0, at("2027-03-01T15:00"));
    let correction!: Promise<unknown>;
    // Stand in for a clock-on that holds the worker's lock while it opens a new entry.
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Worker" WHERE id = ${workerId} FOR UPDATE`;
      correction = correctEntry(director, first.id, { ...closed, jobId: job.id, clockOffAt: null }, NEXT_DAY)
        .then(() => "saved", (e) => e);
      await new Promise((r) => setTimeout(r, 300)); // without the lock the correction would finish here
      await tx.timeEntry.create({ data: { workerId, jobId: job.id, clockOnAt: at("2027-03-01T16:00") } });
    });
    const outcome = await correction;
    expect(outcome).toBeInstanceOf(TimeError);
    expect((outcome as Error).message).toContain("already clocked on elsewhere");
    expect(await db.timeEntry.count({ where: { clockOffAt: null } })).toBe(1);
  });

  it("clocking returns the job number for the worker's confirmation", async () => {
    const on = await clockOn(token, "4821", job.id, at("2027-03-01T07:00"));
    const off = await clockOff(token, "4821", 0, at("2027-03-01T15:00"));
    expect(on.job.number).toBe("J-2027-0001");
    expect(off.job.number).toBe("J-2027-0001");
  });
});

describe("pay rates: the director only", () => {
  const day = async (date: string, breakMinutes = 30) => {
    await clockOn(token, "4821", job.id, at(`${date}T07:00`));
    return clockOff(token, "4821", breakMinutes, at(`${date}T15:30`)); // 8.00 h
  };

  it("only the director role can see or change pay", () => {
    expect(ROLES.filter((r) => can(r, "pay.manage"))).toEqual(["DIRECTOR"]);
  });

  it("costs time at the rate the worker had when they clocked off", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4550, onCostBasisPoints: null });
    const entry = await day("2027-03-01");
    expect(entry.payRateCents).toBe(4550);
    expect(entryCostCents(entry)).toBe(36_400); // 8 h × $45.50
    expect(await labourCostOnJob(director, job.id)).toEqual({ costCents: 36_400, unpricedMinutes: 0 });
  });

  it("a new rate does not change time already costed", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4000, onCostBasisPoints: null });
    await day("2027-03-01");
    await setWorkerPay(director, workerId, { payRateCents: 5000, onCostBasisPoints: null });
    await day("2027-03-02");
    expect(await labourCostOnJob(director, job.id)).toEqual({ costCents: 32_000 + 40_000, unpricedMinutes: 0 });
  });

  it("time worked before any rate was set takes the first rate", async () => {
    await day("2027-03-01");
    expect(await labourCostOnJob(director, job.id)).toEqual({ costCents: 0, unpricedMinutes: 480 });
    await setWorkerPay(director, workerId, { payRateCents: 4000, onCostBasisPoints: null });
    expect(await labourCostOnJob(director, job.id)).toEqual({ costCents: 32_000, unpricedMinutes: 0 });
  });

  it("the director sees costs on the timesheet", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4550, onCostBasisPoints: null });
    await day("2027-03-01");
    const week = await weekTimesheet(director, "2027-03-01");
    expect(week.showPay).toBe(true);
    expect(week.totals[0]).toMatchObject({ minutes: 480, costCents: 36_400, unpriced: false });
  });

  it("accounts gets hours but no rate or cost", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4550, onCostBasisPoints: null });
    await day("2027-03-01");
    const week = await weekTimesheet(accounts, "2027-03-01");
    expect(week.showPay).toBe(false);
    expect(week.totals[0]).toMatchObject({ minutes: 480, costCents: null });
    expect(week.entries[0].costCents).toBeNull();
    expect(JSON.stringify(week)).not.toContain("payRate");
    expect(JSON.stringify(week)).not.toContain("4550");
    expect(await labourCostOnJob(accounts, job.id)).toBeNull();
    expect(await labourCostOnJob(sales, job.id)).toBeNull();
  });

  it("accounts and sales cannot change a pay rate", async () => {
    for (const u of [accounts, sales]) await expect(setWorkerPay(u, workerId, { payRateCents: 9900, onCostBasisPoints: null })).rejects.toThrow(TimeError);
    expect((await db.worker.findUniqueOrThrow({ where: { id: workerId } })).payRateCents).toBeNull();
  });

  it("adds the worker's on-cost to the cost of their time", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4550, onCostBasisPoints: 3500 });
    const entry = await day("2027-03-01");
    expect(entry.onCostBasisPoints).toBe(3500);
    expect(entryCostCents(entry)).toBe(49_140); // 8 h × $45.50 × 1.35
    expect((await weekTimesheet(director, "2027-03-01")).totals[0].costCents).toBe(49_140);
    expect(await labourCostOnJob(director, job.id)).toEqual({ costCents: 49_140, unpricedMinutes: 0 });
  });

  it("a new on-cost does not change time already costed", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4000, onCostBasisPoints: 2500 });
    await day("2027-03-01"); // 8 h × $50.00 = $400
    await setWorkerPay(director, workerId, { payRateCents: 4000, onCostBasisPoints: 0 });
    await day("2027-03-02"); // 8 h × $40.00 = $320
    expect((await labourCostOnJob(director, job.id))!.costCents).toBe(40_000 + 32_000);
  });

  it("time costed before on-costs were set takes the first on-cost", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4000, onCostBasisPoints: null });
    await day("2027-03-01");
    expect((await labourCostOnJob(director, job.id))!.costCents).toBe(32_000); // no on-cost counts as 0%
    await setWorkerPay(director, workerId, { payRateCents: 4000, onCostBasisPoints: 1800 });
    expect((await labourCostOnJob(director, job.id))!.costCents).toBe(37_760); // × 1.18
  });

  it("accounts never gets the on-cost", async () => {
    await setWorkerPay(director, workerId, { payRateCents: 4550, onCostBasisPoints: 3500 });
    await day("2027-03-01");
    const week = JSON.stringify(await weekTimesheet(accounts, "2027-03-01"));
    expect(week).not.toContain("onCost");
    expect(week).not.toContain("3500");
    await expect(setWorkerPay(accounts, workerId, { payRateCents: null, onCostBasisPoints: 0 })).rejects.toThrow(TimeError);
  });

  it("reads and shows on-costs as percentages", () => {
    expect(parseOnCost("35")).toBe(3500);
    expect(parseOnCost("17.5%")).toBe(1750);
    expect(parseOnCost("0")).toBe(0);
    expect(parseOnCost("")).toBeNull();
    for (const bad of ["-5", "101", "abc", "1.234"]) expect(() => parseOnCost(bad)).toThrow(TimeError);
    expect(formatOnCost(1750)).toBe("17.5%");
    expect(formatOnCost(3500)).toBe("35%");
    expect(allInRateCents(4550, 3500)).toBe(6143);
    expect(allInRateCents(4550, null)).toBe(4550);
  });

  it("reads rates in dollars per hour", () => {
    expect(parsePayRate("45.50")).toBe(4550);
    expect(parsePayRate("$38")).toBe(3800);
    expect(parsePayRate(" ")).toBeNull();
    for (const bad of ["0", "-5", "abc", "45.555", "501"]) expect(() => parsePayRate(bad)).toThrow(TimeError);
  });
});

describe("Sydney time", () => {
  it("converts wall times both ways, across daylight saving", () => {
    expect(at("2027-01-15T07:00").toISOString()).toBe("2027-01-14T20:00:00.000Z"); // AEDT, +11
    expect(at("2027-06-15T07:00").toISOString()).toBe("2027-06-14T21:00:00.000Z"); // AEST, +10
    expect(toSydneyInput(at("2027-06-15T07:05"))).toBe("2027-06-15T07:05");
    expect(sydneyDate(new Date("2027-06-14T21:00:00Z"))).toBe("2027-06-15");
    expect(fromSydney("15/06/2027")).toBeNull();
    expect(fromSydney("2027-02-30")).toBeNull();
    expect(fromSydney("2027-13-05")).toBeNull();
    expect(fromSydney("2027-06-15T10:99")).toBeNull();
    expect(fromSydney("2027-06-15T24:00")).toBeNull();
  });

  it("weeks start on Monday", () => {
    expect(mondayOf("2027-03-07")).toBe("2027-03-01"); // Sunday
    expect(mondayOf("2027-03-01")).toBe("2027-03-01");
    const hours = (w: string) => { const { from, to } = weekRange(w); return (to.getTime() - from.getTime()) / 3_600_000; };
    expect(hours("2027-04-05")).toBe(168);
    expect(hours("2027-03-29")).toBe(169); // daylight saving ends on Sunday 04/04/2027
  });
});
