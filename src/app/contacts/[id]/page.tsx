import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { getContact } from "@/modules/contacts/service";
import { can } from "@/modules/auth/permissions";
import { contactHistory } from "@/modules/contacts/history";
import { formatDate } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("contacts.view");
  const contact = await getContact((await params).id);
  if (!contact) notFound();
  const history = await contactHistory(user, contact.id);
  return (
    <>
      <AppHeader user={user} />
      <main>
        <div className="toolbar">
          <h1>{contact.firstName} {contact.lastName}</h1>
          {(can(user.role, "leads.manage") || can(user.role, "leads.all")) && (
            <Link className="button" href={`/leads/new?contactId=${contact.id}`}>Log enquiry</Link>
          )}
        </div>
        <div className="card">
          <dl className="details">
            {contact.role && (<><dt>Role</dt><dd>{contact.role}</dd></>)}
            {contact.company && (
              <>
                <dt>Company</dt>
                <dd><Link href={`/companies/${contact.company.id}`}>{contact.company.name}</Link> ({contact.company.type.label})</dd>
              </>
            )}
            {contact.phone && (<><dt>Phone</dt><dd><a href={`tel:${contact.phone}`}>{contact.phone}</a></dd></>)}
            {contact.email && (<><dt>Email</dt><dd><a href={`mailto:${contact.email}`}>{contact.email}</a></dd></>)}
          </dl>
        </div>
        <h2>History</h2>
        <div className="card" style={{ overflowX: "auto" }}>
          {history.length === 0 ? (
            <p className="muted">Nothing yet. Jobs this contact works on will show here.</p>
          ) : (
            <table aria-label="History">
              <thead><tr><th>Date</th><th>Item</th><th>Company</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={`${h.kind}-${h.id}`}>
                    <td>{formatDate(h.date)}</td>
                    <td className="nowrap"><Link href={`/jobs/${h.id}`}>{h.title}</Link></td>
                    <td>{h.companyName}</td>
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
