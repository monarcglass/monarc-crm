import { requirePermission } from "@/modules/auth/session";
import { listCompanies } from "@/modules/contacts/service";
import { AppHeader } from "@/components/AppHeader";
import { ContactForm } from "./ContactForm";

export default async function NewContactPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const user = await requirePermission("contacts.manage");
  const companies = await listCompanies();
  const { companyId } = await searchParams;
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Add contact</h1>
        <div className="card">
          <ContactForm companies={companies.map(({ id, name }) => ({ id, name }))} companyId={companyId} />
        </div>
      </main>
    </>
  );
}
