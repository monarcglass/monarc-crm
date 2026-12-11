import { db } from "@/lib/db";

// Minimal for now: Step 11 adds job creation from an accepted quote.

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
