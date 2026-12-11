import Link from "next/link";
import { requirePermission } from "@/modules/auth/session";
import { can } from "@/modules/auth/permissions";
import { listCompanies } from "@/modules/contacts/service";
import { AppHeader } from "@/components/AppHeader";

export default async function CompaniesPage() {
  const user = await requirePermission("contacts.view");
  const companies = await listCompanies();
  return (
    <>
      <AppHeader user={user} />
      <main>
        <div className="toolbar">
          <h1>Companies</h1>
          {can(user.role, "contacts.manage") && <Link className="button" href="/companies/new">Add company</Link>}
        </div>
        <div className="card" style={{ overflowX: "auto" }}>
          {companies.length === 0 ? (
            <p className="muted">No companies yet.</p>
          ) : (
            <table>
              <thead><tr><th>Name</th><th>Type</th><th>Contacts</th></tr></thead>
              <tbody>
                {companies.map((c) => (
                  <tr key={c.id}>
                    <td><Link href={`/companies/${c.id}`}>{c.name}</Link></td>
                    <td>{c.type.label}</td>
                    <td>{c._count.contacts}</td>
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
