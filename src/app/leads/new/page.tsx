import { requirePermission } from "@/modules/auth/session";
import { can } from "@/modules/auth/permissions";
import { listContacts } from "@/modules/contacts/service";
import { LISTS, listOptions } from "@/modules/lists/service";
import { possibleOwners } from "@/modules/leads/service";
import { AppHeader } from "@/components/AppHeader";
import { LeadForm } from "./LeadForm";

export default async function NewLeadPage({
  searchParams,
}: {
  searchParams: Promise<{ contactId?: string }>;
}) {
  const user = await requirePermission("leads.manage", "leads.all");
  const [contacts, sources, owners] = await Promise.all([
    listContacts(),
    listOptions(LISTS.leadSource),
    can(user.role, "leads.all") ? possibleOwners() : Promise.resolve(null),
  ]);
  const { contactId } = await searchParams;
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Log enquiry</h1>
        <div className="card">
          <LeadForm
            contacts={contacts.map((c) => ({
              id: c.id,
              label: `${c.firstName} ${c.lastName}${c.company ? ` (${c.company.name})` : ""}`,
            }))}
            sources={sources.map(({ id, label }) => ({ id, label }))}
            owners={owners?.map((o) => ({ id: o.id, label: o.name })) ?? null}
            contactId={contactId}
            ownerId={user.id}
          />
        </div>
      </main>
    </>
  );
}
