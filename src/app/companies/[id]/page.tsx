import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { can } from "@/modules/auth/permissions";
import { getCompany } from "@/modules/contacts/service";
import { AppHeader } from "@/components/AppHeader";
import { canLogQuotes } from "@/modules/quotes/access";
import { BuilderQuotes } from "./BuilderQuotes";

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("contacts.view");
  const company = await getCompany((await params).id);
  if (!company) notFound();
  const showQuotes = canLogQuotes(user);
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>{company.name}</h1>
        <div className="card">
          <dl className="details">
            <dt>Type</dt><dd>{company.type.label}</dd>
            {company.abn && (<><dt>ABN</dt><dd>{company.abn}</dd></>)}
            {company.address && (<><dt>Address</dt><dd>{company.address}</dd></>)}
            {company.paymentTerms && (<><dt>Payment terms</dt><dd>{company.paymentTerms}</dd></>)}
            {company.notes && (<><dt>Notes</dt><dd>{company.notes}</dd></>)}
          </dl>
        </div>
        <div className="toolbar" style={{ marginTop: "1.5rem" }}>
          <h2 style={{ margin: 0 }}>Contacts</h2>
          {can(user.role, "contacts.manage") && (
            <Link className="button" href={`/contacts/new?companyId=${company.id}`}>Add contact</Link>
          )}
        </div>
        <div className="card" style={{ overflowX: "auto" }}>
          {company.contacts.length === 0 ? (
            <p className="muted">No contacts yet.</p>
          ) : (
            <table className="stack" aria-label="Contacts">
              <thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Email</th></tr></thead>
              <tbody>
                {company.contacts.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Name"><Link href={`/contacts/${c.id}`}>{c.firstName} {c.lastName}</Link></td>
                    <td data-label="Role">{c.role}</td>
                    <td data-label="Phone">{c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}</td>
                    <td data-label="Email">{c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {showQuotes && <BuilderQuotes user={user} companyId={company.id} />}
      </main>
    </>
  );
}
