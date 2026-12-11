import { requirePermission } from "@/modules/auth/session";
import { LISTS, listOptions } from "@/modules/lists/service";
import { AppHeader } from "@/components/AppHeader";
import { CompanyForm } from "./CompanyForm";

export default async function NewCompanyPage() {
  const user = await requirePermission("contacts.manage");
  const types = await listOptions(LISTS.companyType);
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Add company</h1>
        <div className="card">
          <CompanyForm types={types.map(({ id, label }) => ({ id, label }))} />
        </div>
      </main>
    </>
  );
}
