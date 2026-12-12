import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/modules/auth/session";
import { getVariationFor, variationCode } from "@/modules/variations/service";
import { LISTS, listOptions } from "@/modules/lists/service";
import { formatAud } from "@/lib/money";
import { todayInSydney } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { VariationForm } from "../../VariationForm";

export default async function VariationPage({ params }: { params: Promise<{ id: string; variationId: string }> }) {
  const user = await requireUser();
  const { id, variationId } = await params;
  const v = await getVariationFor(user, variationId);
  if (!v || v.jobId !== id) notFound();
  const statuses = await listOptions(LISTS.variationStatus);
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href={`/jobs/${id}#variations`}>← Job {v.job.number}</Link></p>
        <h1>{variationCode(v.number)}: {formatAud(v.valueCents)}</h1>
        <p>{v.description}</p>
        <div className="card">
          <VariationForm jobId={id} variationId={v.id} today={todayInSydney()}
            statuses={statuses.map((s) => ({ key: s.key, label: s.label }))}
            current={{ statusKey: v.status.key, approvedOn: v.approvedOn ? v.approvedOn.toISOString().slice(0, 10) : "" }} />
        </div>
      </main>
    </>
  );
}
