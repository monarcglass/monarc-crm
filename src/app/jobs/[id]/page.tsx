import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/modules/auth/session";
import { canSeeJobs, getJobFor } from "@/modules/jobs/service";
import { canManageVariations, jobValue, variationCode, variationsForJob } from "@/modules/variations/service";
import { LISTS, listOptions } from "@/modules/lists/service";
import { formatAud } from "@/lib/money";
import { formatDate, todayInSydney } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { VariationForm } from "./VariationForm";
import { InvoiceCard } from "./InvoiceCard";
import { canManageInvoices, invoicesForJob } from "@/modules/accounting/invoices";
import { canViewTime } from "@/modules/time/workers";
import { labourCostOnJob, minutesOnJob } from "@/modules/time/timesheets";
import { formatHours } from "@/modules/time/sydney";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!canSeeJobs(user)) redirect("/no-access");
  const job = await getJobFor(user, (await params).id);
  if (!job) notFound();
  const variations = (await variationsForJob(user, job.id)) ?? [];
  const value = jobValue(job.contractValueCents, variations);
  const manage = canManageVariations(user, job);
  const statuses = manage ? await listOptions(LISTS.variationStatus) : [];
  const invoices = await invoicesForJob(job.id);
  const minutes = canViewTime(user) ? await minutesOnJob(job.id) : null;
  const labour = await labourCostOnJob(user, job.id); // director only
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
            <dt>Contract value</dt><dd>{formatAud(value.contractCents)} ex GST</dd>
            <dt>Approved variations</dt><dd>{formatAud(value.approvedCents)}</dd>
            <dt>Job value</dt><dd data-testid="job-value"><strong>{formatAud(value.totalCents)}</strong> ex GST</dd>
            {value.pendingCents !== 0 && (
              <><dt>Awaiting approval</dt><dd>{formatAud(value.pendingCents)} (not in job value)</dd></>
            )}
            <dt>Project manager</dt><dd>{job.projectManager.name}</dd>
            {minutes !== null && <><dt>Hours logged</dt><dd data-testid="job-hours">{formatHours(minutes)}</dd></>}
            {labour && (
              <>
                <dt>Labour cost (incl. on-costs)</dt>
                <dd data-testid="job-labour">
                  {formatAud(labour.costCents)}
                  {labour.unpricedMinutes > 0 && ` + ${formatHours(labour.unpricedMinutes)} h with no pay rate`}
                </dd>
              </>
            )}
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

        {invoices.map((inv) => (
          <section key={inv.id}>
            <h2>Deposit invoice</h2>
            <InvoiceCard invoice={inv} manage={canManageInvoices(user)} />
          </section>
        ))}

        <h2 id="variations">Variations</h2>
        <div className="card" style={{ overflowX: "auto" }}>
          {variations.length === 0 ? (
            <p className="muted">No variations yet.</p>
          ) : (
            <table className="stack" aria-label="Variations">
              <thead><tr><th>No.</th><th>Description</th><th>Value</th><th>Status</th><th>Approval</th>{manage && <th></th>}</tr></thead>
              <tbody>
                {variations.map((v) => (
                  <tr key={v.id}>
                    <td data-label="No.">{variationCode(v.number)}</td>
                    <td data-label="Description">{v.description}</td>
                    <td data-label="Value" className="nowrap">{formatAud(v.valueCents)}</td>
                    <td data-label="Status">{v.status.label}{v.approvedOn && ` ${formatDate(v.approvedOn)}`}</td>
                    <td data-label="Approval">
                      {v.documents[0]
                        ? <a href={`/files/${v.documents[0].id}`} target="_blank" rel="noreferrer">Open</a>
                        : <span className="muted">None</span>}
                    </td>
                    {manage && (
                      <td className="actions">
                        <Link href={`/jobs/${job.id}/variations/${v.id}`}>Change status</Link>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {manage && (
          <>
            <h2>Add a variation</h2>
            <div className="card">
              <VariationForm jobId={job.id} statuses={statuses.map((s) => ({ key: s.key, label: s.label }))}
                today={todayInSydney()} />
            </div>
          </>
        )}
      </main>
    </>
  );
}
