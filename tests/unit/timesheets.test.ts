// Hours: staff clock on and off; the director and accounts see everyone's hours,
// correct mistakes and download the week for payroll.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { can, ROLES } from "@/modules/auth/permissions";
import {
  addShift, clockOff, clockOn, deleteShift, openShift, shiftsForWeek, teamWeek, TimeError, updateShift, weekCsv,
} from "@/modules/timesheets/service";
import { formatClock, formatMinutes, sydneyDate, sydneyToUtc, weekStart } from "@/modules/timesheets/time";
import { createTestUser, resetDatabase } from "../helpers/db";

// Tuesday 2 March 2027 in Sydney (daylight saving, UTC+11).
const at = (date: string, time: string) => sydneyToUtc(date, time);
const MONDAY = "2027-03-01";
const NOW = at("2027-03-05", "18:00");
let ivy: User, sam: User, acc: User, director: User;

beforeEach(async () => {
  await resetDatabase(db);
  const pw = "password-12345";
  ({ user: ivy } = await createTestUser(db, { email: "ivy@x.au", name: "Ivy Installer", role: "INSTALLER", password: pw }));
  ({ user: sam } = await createTestUser(db, { email: "sam@x.au", name: "Sam Sales", role: "SALES", password: pw }));
  ({ user: acc } = await createTestUser(db, { email: "acc@x.au", name: "Ali Accounts", role: "ACCOUNTS", password: pw }));
  ({ user: director } = await createTestUser(db, { email: "d@x.au", name: "Dana Director", role: "DIRECTOR", password: pw }));
});
afterAll(() => db.$disconnect());

describe("clock on and off", () => {
  it("records a shift from clock-on to clock-off and totals its hours", async () => {
    await clockOn(ivy, at("2027-03-02", "07:00"));
    expect(await openShift(ivy.id)).not.toBeNull();
    await clockOff(ivy, at("2027-03-02", "15:30"));
    expect(await openShift(ivy.id)).toBeNull();
    const week = await shiftsForWeek(ivy, ivy.id, MONDAY, NOW);
    expect(week!.shifts).toHaveLength(1);
    expect(week!.shifts[0].day).toBe("2027-03-02");
    expect(week!.totalMinutes).toBe(8 * 60 + 30);
  });

  it("cannot clock on twice without clocking off", async () => {
    await clockOn(ivy, at("2027-03-02", "07:00"));
    await expect(clockOn(ivy, at("2027-03-02", "07:01"))).rejects.toThrow("already clocked on");
    expect(await db.timeEntry.count()).toBe(1);
  });

  it("two quick taps of clock on still make only one shift", async () => {
    const results = await Promise.allSettled([clockOn(ivy), clockOn(ivy)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.timeEntry.count()).toBe(1);
  });

  it("cannot clock off without clocking on", async () => {
    await expect(clockOff(ivy)).rejects.toThrow("not clocked on");
  });

  it("adds up several shifts across the week; an open shift counts up to now", async () => {
    await clockOn(ivy, at("2027-03-01", "07:00"));
    await clockOff(ivy, at("2027-03-01", "12:00"));
    await clockOn(ivy, at("2027-03-01", "12:30"));
    await clockOff(ivy, at("2027-03-01", "15:30"));
    await clockOn(ivy, at("2027-03-05", "16:00")); // still on at NOW (18:00)
    const week = await shiftsForWeek(ivy, ivy.id, MONDAY, NOW);
    expect(week!.totalMinutes).toBe(5 * 60 + 3 * 60 + 2 * 60);
  });

  it("every role can clock on", () => {
    for (const role of ROLES) expect(can(role, "time.clock") || can(role, "time.all")).toBe(true);
  });
});

describe("Sydney days and weeks", () => {
  it("a shift belongs to the Sydney day it started, even when that is the day before in UTC", async () => {
    const start = at("2027-03-02", "06:00"); // 19:00 UTC on 1 March
    expect(start.toISOString()).toBe("2027-03-01T19:00:00.000Z");
    expect(sydneyDate(start)).toBe("2027-03-02");
    expect(formatClock(start)).toBe("6:00 am");
  });

  it("weeks run Monday to Sunday", () => {
    expect(weekStart("2027-03-01")).toBe("2027-03-01");
    expect(weekStart("2027-03-07")).toBe("2027-03-01");
    expect(weekStart("2027-03-08")).toBe("2027-03-08");
  });

  it("a shift over the end of daylight saving counts the real time worked", async () => {
    // Clocks go back from 3:00 am to 2:00 am on Sunday 4 April 2027: 22:00 to 06:00 is 9 real hours.
    await addShift(director, ivy.id, { clockOn: at("2027-04-03", "22:00"), clockOff: at("2027-04-04", "06:00") }, at("2027-04-05", "12:00"));
    const week = await shiftsForWeek(ivy, ivy.id, "2027-03-29", at("2027-04-05", "12:00"));
    expect(week!.totalMinutes).toBe(9 * 60);
  });

  it("a shift on Sunday night stays in that week, not the next", async () => {
    const later = at("2027-03-09", "12:00");
    await addShift(director, ivy.id, { clockOn: at("2027-03-07", "20:00"), clockOff: at("2027-03-08", "02:00") }, later);
    expect((await shiftsForWeek(ivy, ivy.id, MONDAY, later))!.totalMinutes).toBe(6 * 60);
    expect((await shiftsForWeek(ivy, ivy.id, "2027-03-08", later))!.totalMinutes).toBe(0);
  });

  it("formats minutes as hours and minutes", () => {
    expect(formatMinutes(0)).toBe("0m");
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(8 * 60 + 5)).toBe("8h 05m");
  });
});

describe("who sees whose hours", () => {
  it("staff see only their own hours", async () => {
    expect(await shiftsForWeek(sam, sam.id, MONDAY)).not.toBeNull();
    expect(await shiftsForWeek(sam, ivy.id, MONDAY)).toBeNull();
    expect(await teamWeek(sam, MONDAY)).toBeNull();
    expect(await weekCsv(sam, MONDAY)).toBeNull();
  });

  it("the director and accounts see everyone", async () => {
    await clockOn(ivy, at("2027-03-02", "07:00"));
    await clockOff(ivy, at("2027-03-02", "15:00"));
    for (const manager of [director, acc]) {
      expect(await shiftsForWeek(manager, ivy.id, MONDAY, NOW)).not.toBeNull();
      const team = await teamWeek(manager, MONDAY, NOW);
      const row = team!.find((r) => r.user.id === ivy.id)!;
      expect(row.days).toEqual([0, 480, 0, 0, 0, 0, 0]);
      expect(row.totalMinutes).toBe(480);
      expect(team!.map((r) => r.user.name)).toEqual(["Ali Accounts", "Dana Director", "Ivy Installer", "Sam Sales"]);
    }
  });

  it("the team view shows who is on now and flags shifts over 12 hours", async () => {
    await clockOn(sam, at("2027-03-05", "17:00"));
    await addShift(director, ivy.id, { clockOn: at("2027-03-02", "06:00"), clockOff: at("2027-03-02", "19:00") }, NOW);
    const team = await teamWeek(director, MONDAY, NOW);
    expect(team!.find((r) => r.user.id === sam.id)).toMatchObject({ clockedOn: true, needsCheck: false });
    expect(team!.find((r) => r.user.id === ivy.id)).toMatchObject({ clockedOn: false, needsCheck: true });
  });

  it("former staff only show in weeks they worked", async () => {
    await db.user.update({ where: { id: sam.id }, data: { active: false } });
    expect((await teamWeek(director, MONDAY, NOW))!.some((r) => r.user.id === sam.id)).toBe(false);
  });
});

describe("corrections", () => {
  it("a manager fixes a forgotten clock-off and the change is recorded", async () => {
    await clockOn(ivy, at("2027-03-02", "07:00"));
    const open = (await openShift(ivy.id))!;
    await updateShift(acc, open.id, { clockOn: at("2027-03-02", "07:00"), clockOff: at("2027-03-02", "15:30") }, NOW);
    const fixed = await db.timeEntry.findUniqueOrThrow({ where: { id: open.id } });
    expect(fixed.clockOff).toEqual(at("2027-03-02", "15:30"));
    expect(fixed.editedById).toBe(acc.id);
    expect(await openShift(ivy.id)).toBeNull();
  });

  it("a manager adds a shift someone forgot to clock", async () => {
    await addShift(director, ivy.id, { clockOn: at("2027-03-03", "07:00"), clockOff: at("2027-03-03", "15:00") }, NOW);
    expect((await shiftsForWeek(ivy, ivy.id, MONDAY, NOW))!.totalMinutes).toBe(480);
  });

  it("staff cannot add, change or remove shifts", async () => {
    const shift = await clockOn(sam, at("2027-03-02", "07:00"));
    const times = { clockOn: at("2027-03-02", "06:00"), clockOff: at("2027-03-02", "20:00") };
    await expect(updateShift(sam, shift.id, times, NOW)).rejects.toThrow(TimeError);
    await expect(addShift(sam, sam.id, times, NOW)).rejects.toThrow(TimeError);
    await expect(deleteShift(sam, shift.id)).rejects.toThrow(TimeError);
  });

  it("rejects impossible times", async () => {
    const day = (on: string, off: string | null) => ({ clockOn: at("2027-03-02", on), clockOff: off ? at("2027-03-02", off) : null });
    await expect(addShift(director, ivy.id, day("15:00", "07:00"), NOW)).rejects.toThrow("after clock-on");
    await expect(addShift(director, ivy.id, { clockOn: at("2027-03-06", "07:00"), clockOff: null }, NOW)).rejects.toThrow("future");
    await expect(addShift(director, ivy.id, { clockOn: at("2027-03-01", "07:00"), clockOff: at("2027-03-02", "08:00") }, NOW)).rejects.toThrow("24 hours");
  });

  it("will not reopen a finished shift, or give someone a second open shift", async () => {
    await clockOn(ivy, at("2027-03-02", "07:00"));
    const done = await clockOff(ivy, at("2027-03-02", "15:00"));
    await expect(updateShift(director, done.id, { clockOn: done.clockOn, clockOff: null }, NOW)).rejects.toThrow("clock-off");
    await clockOn(ivy, at("2027-03-05", "07:00"));
    await expect(addShift(director, ivy.id, { clockOn: at("2027-03-04", "07:00"), clockOff: null }, NOW)).rejects.toThrow("already clocked on");
  });

  it("a manager removes a shift logged by mistake", async () => {
    const shift = await clockOn(ivy, at("2027-03-02", "07:00"));
    await deleteShift(director, shift.id);
    expect(await db.timeEntry.count()).toBe(0);
  });
});

describe("payroll download", () => {
  it("lists each shift with decimal hours, DD/MM/YYYY dates and notes", async () => {
    await clockOn(ivy, at("2027-03-02", "07:00"));
    await clockOff(ivy, at("2027-03-02", "15:45"));
    await addShift(director, ivy.id, { clockOn: at("2027-03-03", "22:00"), clockOff: at("2027-03-04", "06:00") }, NOW);
    await clockOn(sam, at("2027-03-05", "09:00"));
    const lines = (await weekCsv(acc, MONDAY))!.trim().split("\r\n");
    expect(lines).toEqual([
      "Name,Role,Date,Clock on,Clock off,Hours,Note",
      "Ivy Installer,Installer,02/03/2027,7:00 am,3:45 pm,8.75,",
      "Ivy Installer,Installer,03/03/2027,10:00 pm,6:00 am,8.00,Clocked off 04/03/2027; Corrected by manager",
      "Sam Sales,Sales / estimator,05/03/2027,9:00 am,,,Still clocked on",
    ]);
  });
});
