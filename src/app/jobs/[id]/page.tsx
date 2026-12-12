import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/modules/auth/session";
import { canSeeJobs, getJobFor } from "@/modules/jobs/service";
import { formatAud } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!canSeeJobs(user)) redirect("/no-access");
  const job = await getJobFor(user, (await params).id);
  if (!job) notFound();
  const { quote } = job;
  const pdf = quote.documents[0];
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href="/jobs">← Jobs</Link></p>
        <h1>Job {job.number}</h1>
        <div className="card">
          <dl className="details" aria-label="Job details">
            <dt>Builder or client</dt><dd><Link href={`/companies/${job.companyId}`}>{job.company.name}</Link></dd>
            <dt>Stage</dt><dd>{job.stage.label}</dd>
            <dt>Contract value</dt><dd>{formatAud(job.contractValueCents)} ex GST</dd>
            <dt>Project manager</dt><dd>{job.projectManager.name}</dd>
            <dt>Deposit</dt><dd>{formatAud(job.depositCents)} received {formatDate(job.depositReceivedOn)}</dd>
            <dt>Quote</dt><dd>{quote.number} Rev {quote.revision}</dd>
            <dt>Quote PDF</dt>
            <dd>{pdf ? <a href={`/files/${pdf.id}`} target="_blank" rel="noreferrer">Open quote PDF</a> : "None attached"}</dd>
            {quote.lead && (
              <>
                <dt>Lead</dt>
                <dd>{quote.lead.contact.firstName} {quote.lead.contact.lastName}</dd>
              </>
            )}
          </dl>
        </div>
      </main>
    </>
  );
}
