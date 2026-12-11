import { jobsForContact } from "@/modules/jobs/service";

export type HistoryEntry = {
  kind: "job";
  id: string;
  title: string;
  companyName: string;
  date: Date;
};

/**
 * A contact's history, newest first. Jobs only for now; leads, quotes,
 * calls, emails and site notes join here as their steps are built.
 */
export async function contactHistory(contactId: string): Promise<HistoryEntry[]> {
  const jobs = await jobsForContact(contactId);
  return jobs.map((job) => ({
    kind: "job",
    id: job.id,
    title: `Job ${job.number}`,
    companyName: job.company.name,
    date: job.createdAt,
  }));
}
