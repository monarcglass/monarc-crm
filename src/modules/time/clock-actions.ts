"use server";

// Public actions for the worker's clock page: no CRM login, the link and PIN identify them.
import { revalidatePath } from "next/cache";
import { clockOff, clockOn, parseBreakMinutes } from "./clock";
import { clockPath, TimeError } from "./workers";
import { workedMinutes } from "./timesheets";
import { formatHours, formatTime } from "./sydney";
import { db } from "@/lib/db";

export type ClockState = { error?: string; done?: string };

export async function clockAction(token: string, _: ClockState, form: FormData): Promise<ClockState> {
  const pin = String(form.get("pin") ?? "");
  try {
    if (form.get("do") === "on") {
      const entry = await clockOn(token, pin, String(form.get("jobId") ?? ""));
      const job = await db.job.findUniqueOrThrow({ where: { id: entry.jobId } });
      revalidatePath(clockPath(token));
      return { done: `Clocked on at ${formatTime(entry.clockOnAt)} to job ${job.number}.` };
    }
    const entry = await clockOff(token, pin, parseBreakMinutes(String(form.get("breakMinutes") ?? "")));
    const job = await db.job.findUniqueOrThrow({ where: { id: entry.jobId } });
    revalidatePath(clockPath(token));
    return {
      done: `Clocked off at ${formatTime(entry.clockOffAt!)}. ${formatHours(workedMinutes(entry))} hours on job ${job.number}.`,
    };
  } catch (e) {
    if (e instanceof TimeError) return { error: e.message };
    throw e;
  }
}
