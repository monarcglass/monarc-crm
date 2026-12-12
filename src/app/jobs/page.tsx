import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/modules/auth/session";
import { canSeeJobs, listJobs } from "@/modules/jobs/service";
import { formatAud } from "@/lib/money";
import { jobValue } from "@/modules/variations/service";
import { AppHeader } from "@/components/AppHeader";

export default async function JobsPage() {
  const user = await requireUser();
  if (!canSeeJobs(user)) redirect("/no-access");
  const jobs = await listJobs(user);
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Jobs</h1>
        <div className="card" style={{ overflowX: "auto" }}>
          {jobs.length === 0 ? (
            <p className="muted">No jobs yet. A job is created when an accepted quote&apos;s deposit is recorded.</p>
          ) : (
            <table className="stack" aria-label="Jobs">
              <thead><tr><th>Job</th><th>Builder or client</th><th>Stage</th><th>Job value</th><th>Project manager</th></tr></thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td data-label="Job"><Link href={`/jobs/${j.id}`}>{j.number}</Link></td>
                    <td data-label="Builder">{j.company.name}</td>
                    <td data-label="Stage">{j.stage.label}</td>
                    <td data-label="Value" className="nowrap">{formatAud(jobValue(j.contractValueCents, j.variations).totalCents)}</td>
                    <td data-label="PM">{j.projectManager.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </>
  );
}
