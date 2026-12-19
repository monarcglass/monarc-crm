import type { Job, User } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/modules/auth/permissions";

type Actor = Pick<User, "id" | "role">;

export class JobError extends Error {}

/** Who may change the people on a job: its project manager, or the director. */
export function canManageJobContacts(actor: Actor, job: Pick<Job, "projectManagerId">) {
  if (can(actor.role, "settings.manage")) return true;
  return can(actor.role, "jobs.assigned") && job.projectManagerId === actor.id;
}

async function jobToManage(actor: Actor, jobId: string) {
  const job = await db.job.findUnique({ where: { id: jobId }, select: { projectManagerId: true } });
  if (!job || !canManageJobContacts(actor, job)) throw new JobError("You cannot change the people on this job.");
}

/** Links a contact (e.g. the architect) to a job. Linking twice changes nothing. */
export async function linkContactToJob(actor: Actor, jobId: string, contactId: string) {
  await jobToManage(actor, jobId);
  if (!contactId || !(await db.contact.findUnique({ where: { id: contactId }, select: { id: true } }))) {
    throw new JobError("Choose a contact.");
  }
  return db.jobContact.upsert({
    where: { jobId_contactId: { jobId, contactId } },
    create: { jobId, contactId },
    update: {},
  });
}

/** Takes a contact off a job. The contact itself stays. */
export async function unlinkContactFromJob(actor: Actor, jobId: string, contactId: string) {
  await jobToManage(actor, jobId);
  await db.jobContact.deleteMany({ where: { jobId, contactId } });
}

/** The contacts linked to a job, in the order they were added. Check the job is visible first (getJobFor). */
export async function contactsOnJob(jobId: string) {
  const links = await db.jobContact.findMany({
    where: { jobId },
    include: { contact: { include: { company: true } } },
    orderBy: { createdAt: "asc" },
  });
  return links.map((l) => l.contact);
}

/** Jobs a contact is linked to that the actor may see, newest first, with each job's company. */
export function jobsForContact(actor: Actor, contactId: string) {
  return db.job.findMany({
    where: { contacts: { some: { contactId } }, ...visibleJobs(actor) },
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

/** The filter for jobs the actor may see: all of them, their own, or none. */
function visibleJobs(actor: Actor) {
  if (can(actor.role, "jobs.view")) return {};
  return can(actor.role, "jobs.assigned") ? { projectManagerId: actor.id } : { id: { in: [] } };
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
