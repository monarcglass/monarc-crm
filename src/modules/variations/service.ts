import type { Job, User, Variation } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";
import { dateOnly, todayInSydney } from "@/lib/format";
import { LISTS } from "@/modules/lists/service";
import { canSeeJob } from "@/modules/jobs/service";
import { saveDocument } from "@/modules/files/service";

export class VariationError extends Error {}

type Actor = Pick<User, "id" | "role">;
type ApprovalFile = { bytes: Uint8Array; fileName: string; contentType: string; ext: string } | null;

/** The job's project manager, or the director, can add and update its variations. */
export function canManageVariations(actor: Actor, job: Pick<Job, "projectManagerId">) {
  if (can(actor.role, "settings.manage")) return true;
  return can(actor.role, "variations.manage") && job.projectManagerId === actor.id;
}

export const variationCode = (n: number) => `V${String(n).padStart(2, "0")}`;

/** Original contract value, plus approved variations, is the job value. */
export function jobValue(
  contractValueCents: number,
  variations: { valueCents: number; status: { key: string } }[],
) {
  const sum = (key: string[]) =>
    variations.filter((v) => key.includes(v.status.key)).reduce((n, v) => n + v.valueCents, 0);
  const approvedCents = sum(["APPROVED"]);
  return {
    contractCents: contractValueCents,
    approvedCents,
    pendingCents: sum(["DRAFT", "SENT"]),
    totalCents: contractValueCents + approvedCents,
  };
}

async function statusFor(key: string) {
  const status = await db.listOption.findFirst({ where: { list: LISTS.variationStatus, key, active: true } });
  if (!status) throw new VariationError("Choose the variation status.");
  return status;
}

function checkApproval(statusKey: string, approvedOn: Date | null | undefined, today: Date) {
  if (statusKey !== "APPROVED") return null;
  const date = approvedOn ?? today;
  if (Number.isNaN(date.getTime())) throw new VariationError("Enter the date the client approved it.");
  if (date > today) throw new VariationError("The approval date cannot be in the future.");
  return date;
}

async function attach(actor: Actor, variationId: string, file: ApprovalFile) {
  if (file) await saveDocument({ ...file, uploadedById: actor.id, variationId });
}

export async function addVariation(
  actor: Actor,
  jobId: string,
  input: { description: string; valueCents: number; statusKey: string; approvedOn?: Date | null; file?: ApprovalFile },
  today: Date = dateOnly(todayInSydney()),
): Promise<Variation> {
  const job = await db.job.findUnique({ where: { id: jobId } });
  if (!job || !canManageVariations(actor, job)) throw new VariationError("You cannot add variations to this job.");
  const description = (input.description ?? "").trim();
  if (!description) throw new VariationError("Describe the variation.");
  if (description.length > 1000) throw new VariationError("Keep the description under 1,000 characters.");
  if (!Number.isInteger(input.valueCents) || input.valueCents === 0) {
    throw new VariationError("Enter the variation value in dollars (use a minus sign for a credit).");
  }
  const status = await statusFor(input.statusKey);
  const approvedOn = checkApproval(status.key, input.approvedOn, today);

  const variation = await db.$transaction(async (tx) => {
    const last = await tx.variation.findFirst({ where: { jobId }, orderBy: { number: "desc" } });
    return tx.variation.create({
      data: {
        jobId, number: (last?.number ?? 0) + 1, description, valueCents: input.valueCents,
        statusId: status.id, approvedOn, createdById: actor.id,
      },
    });
  });
  await attach(actor, variation.id, input.file ?? null);
  return variation;
}

/** Changes a variation's status. Approved records the approval date; other statuses clear it. */
export async function updateVariationStatus(
  actor: Actor,
  variationId: string,
  input: { statusKey: string; approvedOn?: Date | null; file?: ApprovalFile },
  today: Date = dateOnly(todayInSydney()),
): Promise<Variation> {
  const variation = await db.variation.findUnique({ where: { id: variationId }, include: { job: true } });
  if (!variation || !canManageVariations(actor, variation.job)) throw new VariationError("You cannot change this variation.");
  const status = await statusFor(input.statusKey);
  const approvedOn = checkApproval(status.key, input.approvedOn, today);
  const updated = await db.variation.update({ where: { id: variation.id }, data: { statusId: status.id, approvedOn } });
  await attach(actor, variation.id, input.file ?? null);
  return updated;
}

/** A job's variations (oldest first) with their approval files, if the actor may see the job. */
export async function variationsForJob(actor: Actor, jobId: string) {
  const job = await db.job.findUnique({ where: { id: jobId } });
  if (!job || !canSeeJob(actor, job)) return null;
  return db.variation.findMany({
    where: { jobId },
    include: { status: true, documents: { orderBy: { createdAt: "desc" } } },
    orderBy: { number: "asc" },
  });
}

export async function getVariationFor(actor: Actor, id: string) {
  const v = await db.variation.findUnique({
    where: { id },
    include: { job: true, status: true, documents: { orderBy: { createdAt: "desc" } } },
  });
  return v && canManageVariations(actor, v.job) ? v : null;
}
