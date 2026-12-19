"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { appOrigin } from "@/lib/origin";
import {
  addWorker, clockPath, newWorkerLink, parseOnCost, parsePayRate, setWorkerActive, setWorkerPay, setWorkerPin, TimeError,
} from "./workers";
import { correctEntry } from "./timesheets";
import { parseBreakMinutes } from "./clock";
import { fromSydney, mondayOf, sydneyDate } from "./sydney";

export type WorkerState = { error?: string; link?: string; name?: string; saved?: boolean };

const linkFor = async (token: string) => `${await appOrigin()}${clockPath(token)}`;

function failed(e: unknown): WorkerState {
  if (e instanceof TimeError) return { error: e.message };
  throw e;
}

export async function addWorkerAction(_: WorkerState, form: FormData): Promise<WorkerState> {
  const actor = await requirePermission("time.manage");
  try {
    const { worker, token } = await addWorker(actor, {
      name: String(form.get("name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      pin: String(form.get("pin") ?? ""),
      payRateCents: parsePayRate(String(form.get("payRate") ?? "")),
      onCostBasisPoints: parseOnCost(String(form.get("onCost") ?? "")),
    });
    revalidatePath("/settings/workers");
    return { name: worker.name, link: await linkFor(token) };
  } catch (e) {
    return failed(e);
  }
}

export async function newLinkAction(workerId: string, _: WorkerState): Promise<WorkerState> {
  const actor = await requirePermission("time.manage");
  try {
    return { link: await linkFor(await newWorkerLink(actor, workerId)) };
  } catch (e) {
    return failed(e);
  }
}

export async function setPinAction(workerId: string, _: WorkerState, form: FormData): Promise<WorkerState> {
  const actor = await requirePermission("time.manage");
  try {
    await setWorkerPin(actor, workerId, String(form.get("pin") ?? ""));
    revalidatePath(`/settings/workers/${workerId}`); // a new PIN lifts a lock: show that
    return { saved: true };
  } catch (e) {
    return failed(e);
  }
}

export async function setPayAction(workerId: string, _: WorkerState, form: FormData): Promise<WorkerState> {
  const actor = await requirePermission("pay.manage");
  try {
    await setWorkerPay(actor, workerId, {
      payRateCents: parsePayRate(String(form.get("payRate") ?? "")),
      onCostBasisPoints: parseOnCost(String(form.get("onCost") ?? "")),
    });
  } catch (e) {
    return failed(e);
  }
  revalidatePath("/settings/workers");
  revalidatePath(`/settings/workers/${workerId}`);
  return { saved: true };
}

export async function setActiveAction(workerId: string, active: boolean): Promise<void> {
  const actor = await requirePermission("time.manage");
  await setWorkerActive(actor, workerId, active);
  revalidatePath("/settings/workers");
  revalidatePath(`/settings/workers/${workerId}`);
}

export type CorrectState = { error?: string };

export async function correctEntryAction(entryId: string, _: CorrectState, form: FormData): Promise<CorrectState> {
  const actor = await requirePermission("time.manage");
  let week: string;
  try {
    const clockOnAt = fromSydney(String(form.get("clockOnAt") ?? ""));
    const offInput = String(form.get("clockOffAt") ?? "");
    const clockOffAt = offInput ? fromSydney(offInput) : null;
    if (!clockOnAt || (offInput && !clockOffAt)) return { error: "Enter valid dates and times." };
    await correctEntry(actor, entryId, {
      jobId: String(form.get("jobId") ?? ""),
      clockOnAt,
      clockOffAt,
      breakMinutes: parseBreakMinutes(String(form.get("breakMinutes") ?? "")),
      wasOpen: form.get("wasOpen") === "1",
    });
    week = mondayOf(sydneyDate(clockOnAt));
  } catch (e) {
    if (e instanceof TimeError) return { error: e.message };
    throw e;
  }
  revalidatePath("/timesheets");
  redirect(`/timesheets?week=${week}`);
}
