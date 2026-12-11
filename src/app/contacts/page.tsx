import Link from "next/link";
import { requirePermission } from "@/modules/auth/session";
import { can } from "@/modules/auth/permissions";
import { listContacts } from "@/modules/contacts/service";
import { AppHeader } from "@/components/AppHeader";

export default async function ContactsPage() {
  const user = await requirePermission("contacts.view");
  const contacts = await listContacts();
  return (
    <>
      <AppHeader user={user} />
      <main>
        <div className="toolbar">
          <h1>Contacts</h1>
          {can(user.role, "contacts.manage") && <Link className="button" href="/contacts/new">Add contact</Link>}
        </div>
        <div className="card" style={{ overflowX: "auto" }}>
          {contacts.length === 0 ? (
            <p className="muted">No contacts yet.</p>
          ) : (
            <table>
              <thead><tr><th>Name</th><th>Company</th><th>Phone</th><th>Email</th></tr></thead>
              <tbody>
                {contacts.map((c) => (
                  <tr key={c.id}>
                    <td><Link href={`/contacts/${c.id}`}>{c.firstName} {c.lastName}</Link></td>
                    <td>{c.company && <Link href={`/companies/${c.company.id}`}>{c.company.name}</Link>}</td>
                    <td>{c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}</td>
                    <td>{c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}</td>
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
