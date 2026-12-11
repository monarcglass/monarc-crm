import Link from "next/link";
import { requirePermission } from "@/modules/auth/session";
import { can } from "@/modules/auth/permissions";
import { pipeline } from "@/modules/leads/service";
import { formatAudWhole } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";

export default async function LeadsPage() {
  const user = await requirePermission("leads.manage", "leads.all");
  const columns = await pipeline(user);
  const showOwner = can(user.role, "leads.all");
  return (
    <>
      <AppHeader user={user} />
      <main className="wide">
        <div className="toolbar">
          <h1>Leads</h1>
          <Link className="button" href="/leads/new">Log enquiry</Link>
        </div>
        <div className="board">
          {columns.map(({ stage, leads, totalCents }) => (
            <section key={stage.id} className="column" aria-label={stage.label}>
              <h2>{stage.label}</h2>
              <p className="meta">
                {leads.length} {leads.length === 1 ? "lead" : "leads"}
                {totalCents > 0 && ` · ${formatAudWhole(totalCents)}`}
              </p>
              <ul>
                {leads.map((lead) => (
                  <li key={lead.id} className="lead-card">
                    <strong>{lead.contact.firstName} {lead.contact.lastName}</strong>
                    {lead.company && <span className="small">{lead.company.name}<br /></span>}
                    <span className="small">
                      {lead.source.label}
                      {lead.estimatedValueCents != null && ` · ${formatAudWhole(lead.estimatedValueCents)}`}
                    </span>
                    {lead.nextActionDate && (
                      <span className="small"><br />Next action {formatDate(lead.nextActionDate)}</span>
                    )}
                    {showOwner && <span className="small"><br />{lead.owner.name}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
