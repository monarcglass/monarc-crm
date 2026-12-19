"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/modules/auth/session";
import { addShift, clockOff, clockOn, deleteShift, TimeError, updateShift, type ShiftInput } from "./service";
import { addDays, isHhmm, isIsoDate, sydneyToUtc, weekStart } from "./time";

export type FormState = { error?: string };

function refresh() {
  revalidatePath("/");
  revalidatePath("/time");
}

export async function clockAction(direction: "on" | "off"): Promise<FormState> {
  const actor = await requireUser();
  try {
    if (direction === "on") await clockOn(actor);
    else await clockOff(actor);
  } catch (e) {
    if (e instanceof TimeError) return { error: e.message };
    throw e;
  }
  refresh();
  return {};
}

/** Reads date + clock-on time + clock-off time. A clock-off earlier than clock-on is the next morning. */
function readShift(form: FormData): { input: ShiftInput; date: string } {
  const date = String(form.get("date") ?? "");
  const on = String(form.get("clockOn") ?? "");
  const off = String(form.get("clockOff") ?? "");
  if (!isIsoDate(date)) throw new TimeError("Enter the date of the shift.");
  if (!isHhmm(on)) throw new TimeError("Enter the clock-on time.");
  if (off && !isHhmm(off)) throw new TimeError("Enter a valid clock-off time.");
  const clockOnAt = sydneyToUtc(date, on);
  const clockOffAt = off ? sydneyToUtc(off <= on ? addDays(date, 1) : date, off) : null;
  return { input: { clockOn: clockOnAt, clockOff: clockOffAt }, date };
}

const backTo = (userId: string, date: string) => `/time?user=${userId}&week=${weekStart(date)}`;

export async function saveShiftAction(
  target: { entryId?: string; userId: string },
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await requireUser();
  let date: string;
  try {
    const read = readShift(form);
    date = read.date;
    if (target.entryId) await updateShift(actor, target.entryId, read.input);
    else await addShift(actor, target.userId, read.input);
  } catch (e) {
    if (e instanceof TimeError) return { error: e.message };
    throw e;
  }
  refresh();
  redirect(backTo(target.userId, date));
}

export async function deleteShiftAction(entryId: string, userId: string, date: string): Promise<FormState> {
  const actor = await requireUser();
  try {
    await deleteShift(actor, entryId);
  } catch (e) {
    if (e instanceof TimeError) return { error: e.message };
    throw e;
  }
  refresh();
  redirect(backTo(userId, date));
}
