import type { Job, User } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";

type Actor = Pick<User, "id" | "role">;

/** Links a contact (e.g. the architect) to a job. */
export function linkContactToJob(jobId: string, contactId: string) {
  return db.jobContact.upsert({
    where: { jobId_contactId: { jobId, contactId } },
    create: { jobId, contactId },
    update: {},
  });
}

/** Jobs a contact is linked to, newest first, with each job's company. */
export function jobsForContact(contactId: string) {
  return db.job.findMany({
    where: { contacts: { some: { contactId } } },
    include: { company: true },
    orderBy: { createdAt: "desc" },
  });
}

export function canSeeJobs(actor: Pick<User, "role">) {
  return can(actor.role, "jobs.view") || can(actor.role, "jobs.assigned");
}

/** Every job for jobs.view; only their own for project managers. */
export function canSeeJob(actor: Actor, job: Pick<Job, "projectManagerId">) {
  if (can(actor.role, "jobs.view")) return true;
  return can(actor.role, "jobs.assigned") && job.projectManagerId === actor.id;
}

function visibleJobs(actor: Actor) {
  return can(actor.role, "jobs.view") ? {} : { projectManagerId: actor.id };
}

export function listJobs(actor: Actor) {
  return db.job.findMany({
    where: visibleJobs(actor),
    include: { company: true, stage: true, projectManager: true, variations: { include: { status: true } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function getJobFor(actor: Actor, id: string) {
  const job = await db.job.findUnique({
    where: { id },
    include: {
      company: true,
      stage: true,
      projectManager: true,
      quote: {
        include: {
          documents: { orderBy: { createdAt: "desc" }, take: 1 },
          lead: { include: { contact: true } },
        },
      },
    },
  });
  return job && canSeeJob(actor, job) ? job : null;
}

/** Active users who can manage jobs: project managers, then directors. */
export async function possibleProjectManagers() {
  return db.user.findMany({
    where: { active: true, role: { in: ["PROJECT_MANAGER", "DIRECTOR"] } },
    orderBy: [{ role: "desc" }, { name: "asc" }],
  });
}
