import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { can } from "@/modules/auth/permissions";
import { getLeadFor } from "@/modules/leads/service";
import { listOptions } from "@/modules/lists/service";
import { MEASURE_LISTS } from "@/modules/measures/service";
import { formatAud } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { SiteForm } from "./SiteForm";
import { canLogQuotes } from "@/modules/quotes/access";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("leads.manage", "leads.all");
  const lead = await getLeadFor(user, (await params).id);
  if (!lead) notFound();
  const canMeasure = can(user.role, "measures.manage") || can(user.role, "leads.all");
  const [jobTypes, bals, winds] = canMeasure
    ? await Promise.all([MEASURE_LISTS.jobType, MEASURE_LISTS.bal, MEASURE_LISTS.wind].map((l) => listOptions(l)))
    : [[], [], []];
  const opts = (list: { id: string; label: string }[]) => list.map(({ id, label }) => ({ id, label }));
  const name = `${lead.contact.firstName} ${lead.contact.lastName}`;
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href="/leads">← Leads</Link></p>
        <div className="toolbar">
          <h1>{name}</h1>
          {canLogQuotes(user) && (
            <Link
              className="button"
              href={`/quotes/new?leadId=${lead.id}${lead.companyId ? `&companyId=${lead.companyId}` : ""}`}
            >
              Log quote
            </Link>
          )}
        </div>
        <div className="card">
          <dl className="details">
            <dt>Contact</dt><dd><Link href={`/contacts/${lead.contact.id}`}>{name}</Link></dd>
            {lead.company && (<><dt>Company</dt><dd>{lead.company.name}</dd></>)}
            <dt>Stage</dt><dd>{lead.stage.label}{lead.lostReason && ` (${lead.lostReason.label})`}</dd>
            <dt>Source</dt><dd>{lead.source.label}</dd>
            <dt>Owner</dt><dd>{lead.owner.name}</dd>
            {lead.estimatedValueCents != null && (<><dt>Estimated value</dt><dd>{formatAud(lead.estimatedValueCents)} ex GST</dd></>)}
            {lead.nextActionDate && (<><dt>Next action</dt><dd>{formatDate(lead.nextActionDate)}</dd></>)}
            <dt>Logged</dt><dd>{formatDate(lead.createdAt)}</dd>
            {lead.notes && (<><dt>Notes</dt><dd>{lead.notes}</dd></>)}
          </dl>
        </div>

        <h2>Site measure</h2>
        {lead.sites.length > 0 && (
          <div className="card" style={{ marginBottom: "1rem" }}>
            <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
              {lead.sites.map((s) => (
                <li key={s.id}>
                  <Link href={`/sites/${s.id}`}>{s.address}</Link>{" "}
                  <span className="muted">· {s.jobType.label} · {s._count.openings} {s._count.openings === 1 ? "opening" : "openings"}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {canMeasure && (
          <details className="card" open={lead.sites.length === 0}>
            <summary style={{ fontWeight: 600, cursor: "pointer" }}>Add a site</summary>
            <SiteForm leadId={lead.id} jobTypes={opts(jobTypes)} bals={opts(bals)} winds={opts(winds)} />
          </details>
        )}
      </main>
    </>
  );
}
