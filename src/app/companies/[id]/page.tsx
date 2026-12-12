import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { can } from "@/modules/auth/permissions";
import { getCompany } from "@/modules/contacts/service";
import { AppHeader } from "@/components/AppHeader";
import { canLogQuotes } from "@/modules/quotes/access";
import { companyQuoteTotals, quotesForCompany } from "@/modules/quotes/service";
import { formatAud } from "@/lib/money";
import { formatDate } from "@/lib/format";

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("contacts.view");
  const company = await getCompany((await params).id);
  if (!company) notFound();
  const showQuotes = canLogQuotes(user);
  const [quotes, totals] = showQuotes
    ? await Promise.all([quotesForCompany(user, company.id), companyQuoteTotals(user, company.id)])
    : [[], null];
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
        {showQuotes && (
          <>
            <div className="toolbar" style={{ marginTop: "1.5rem" }} id="quotes">
              <h2 style={{ margin: 0 }}>Quotes</h2>
              <Link className="button" href={`/quotes/new?companyId=${company.id}`}>Log quote</Link>
            </div>
            {totals && totals.quoteCount > 0 && (
              <p data-testid="quote-totals">
                Total quoted: <strong>{formatAud(totals.totalQuotedCents)}</strong> ex GST across{" "}
                {totals.quoteCount} {totals.quoteCount === 1 ? "quote" : "quotes"}
                <span className="muted"> (latest revisions only)</span>
              </p>
            )}
            <div className="card" style={{ overflowX: "auto" }}>
              {quotes.length === 0 ? (
                <p className="muted">No quotes yet.</p>
              ) : (
                <table aria-label="Quotes" className="stack">
                  <thead>
                    <tr><th>Number</th><th>Rev</th><th>Value ex GST</th><th>Status</th><th>Sent</th><th>PDF</th><th></th></tr>
                  </thead>
                  <tbody>
                    {quotes.map((q) => (
                      <tr key={q.id} className={q.isLatest ? undefined : "superseded"}>
                        <td data-label="Number" className="nowrap">{q.number}</td>
                        <td data-label="Rev">{q.revision}</td>
                        <td data-label="Value ex GST" className="nowrap">{formatAud(q.valueCents)}</td>
                        <td data-label="Status">{q.isLatest ? q.status.label : `Superseded (${q.status.label})`}</td>
                        <td data-label="Sent">{formatDate(q.sentDate)}</td>
                        <td data-label="PDF">
                          {q.documents[0] ? (
                            <a href={`/files/${q.documents[0].id}`} target="_blank" rel="noreferrer">
                              PDF<span className="visually-hidden"> of {q.number} Rev {q.revision}</span>
                            </a>
                          ) : (
                            <span className="muted">None</span>
                          )}
                        </td>
                        <td>
                          {q.isLatest && (
                            <Link href={`/quotes/new?reviseId=${q.id}`} aria-label={`New revision of ${q.number}`}>
                              New revision
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </main>
    </>
  );
}
