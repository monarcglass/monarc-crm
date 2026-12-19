import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/modules/auth/session";
import { canManageJobContacts, canSeeJobs, contactsOnJob, getJobFor } from "@/modules/jobs/service";
import { unlinkContactAction } from "@/modules/jobs/actions";
import { listContacts } from "@/modules/contacts/service";
import { can } from "@/modules/auth/permissions";
import { canManageVariations, jobValue, variationCode, variationsForJob } from "@/modules/variations/service";
import { LISTS, listOptions } from "@/modules/lists/service";
import { formatAud } from "@/lib/money";
import { formatDate, todayInSydney } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { VariationForm } from "./VariationForm";
import { InvoiceCard } from "./InvoiceCard";
import { LinkContactForm } from "./LinkContactForm";
import { canManageInvoices, invoicesForJob } from "@/modules/accounting/invoices";
import { timeOnJob } from "@/modules/time/timesheets";
import { formatHours } from "@/modules/time/sydney";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!canSeeJobs(user)) redirect("/no-access");
  const job = await getJobFor(user, (await params).id);
  if (!job) notFound();
  const manage = canManageVariations(user, job);
  const managePeople = canManageJobContacts(user, job);
  const [visibleVariations, statuses, invoices, { minutes, labour }, people, allContacts] = await Promise.all([
    variationsForJob(user, job.id),
    manage ? listOptions(LISTS.variationStatus) : [],
    invoicesForJob(job.id),
    timeOnJob(user, job.id), // hours for timesheet viewers, labour cost for the director only
    contactsOnJob(job.id),
    managePeople ? listContacts() : [],
  ]);
  const onJob = new Set(people.map((p) => p.id));
  const canOpenContacts = can(user.role, "contacts.view");
  const variations = visibleVariations ?? [];
  const value = jobValue(job.contractValueCents, variations);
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

        <h2 id="people">People on this job</h2>
        <div className="card" style={{ overflowX: "auto" }}>
          {people.length === 0 ? (
            <p className="muted">
              No one yet.{managePeople && " Add the architect, site supervisor or owner so this job shows in their history."}
            </p>
          ) : (
            <table className="stack" aria-label="People on this job">
              <thead><tr><th>Name</th><th>Role</th><th>Company</th><th>Phone</th>{managePeople && <th></th>}</tr></thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id}>
                    <td data-label="Name">
                      {canOpenContacts
                        ? <Link href={`/contacts/${p.id}`}>{p.firstName} {p.lastName}</Link>
                        : `${p.firstName} ${p.lastName}`}
                    </td>
                    <td data-label="Role">{p.role}</td>
                    <td data-label="Company">{p.company?.name}</td>
                    <td data-label="Phone">{canOpenContacts && p.phone && <a href={`tel:${p.phone}`}>{p.phone}</a>}</td>
                    {managePeople && (
                      <td className="actions">
                        <form action={unlinkContactAction.bind(null, job.id, p.id)}>
                          <button type="submit" className="link" aria-label={`Remove ${p.firstName} ${p.lastName}`}>Remove</button>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {managePeople && (
            <LinkContactForm jobId={job.id} canAddContacts={can(user.role, "contacts.manage")}
              contacts={allContacts.filter((c) => !onJob.has(c.id)).map((c) => ({
                id: c.id,
                label: `${c.firstName} ${c.lastName}${c.company ? ` (${c.company.name})` : ""}`,
              }))} />
          )}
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
