import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { getSiteFor, MEASURE_LISTS, nextOpeningCode } from "@/modules/measures/service";
import { listOptions } from "@/modules/lists/service";
import { AppHeader } from "@/components/AppHeader";
import { OpeningForm } from "./OpeningForm";

export default async function NewOpeningPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ code?: string }>;
}) {
  const user = await requirePermission("measures.manage", "leads.all");
  const site = await getSiteFor(user, (await params).id);
  if (!site) notFound();
  const wallTypes = await listOptions(MEASURE_LISTS.wallType);
  const { code } = await searchParams;
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href={`/sites/${site.id}`}>← {site.address}</Link></p>
        <h1>Add opening</h1>
        <div className="card">
          <OpeningForm
            siteId={site.id}
            code={code || nextOpeningCode(site.openings.map((o) => o.code))}
            wallTypes={wallTypes.map(({ id, label }) => ({ id, label }))}
          />
        </div>
      </main>
    </>
  );
}
