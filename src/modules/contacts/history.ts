import type { User } from "@prisma/client";
import { jobsForContact } from "@/modules/jobs/service";

export type HistoryEntry = {
  kind: "job";
  id: string;
  title: string;
  companyName: string;
  date: Date;
};

/**
 * A contact's history, newest first: the jobs they are linked to that the viewer may see.
 * Leads, quotes, calls, emails and site notes are not part of it yet.
 */
export async function contactHistory(actor: Pick<User, "id" | "role">, contactId: string): Promise<HistoryEntry[]> {
  const jobs = await jobsForContact(actor, contactId);
  return jobs.map((job) => ({
    kind: "job",
    id: job.id,
    title: `Job ${job.number}`,
    companyName: job.company.name,
    date: job.createdAt,
  }));
}
