import { requirePermission } from "@/modules/auth/session";
import { can } from "@/modules/auth/permissions";
import { listCompanies } from "@/modules/contacts/service";
import { LISTS, listOptions } from "@/modules/lists/service";
import { db } from "@/lib/db";
import { todayInSydney } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { QuoteForm } from "./QuoteForm";
import { notFound } from "next/navigation";
import { revisionStart } from "@/modules/quotes/service";

export default async function NewQuotePage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string; leadId?: string; reviseId?: string }>;
}) {
  const user = await requirePermission("quotes.manage", "quotes.all");
  const [companies, statuses, leads] = await Promise.all([
    listCompanies(),
    listOptions(LISTS.quoteStatus),
    db.lead.findMany({
      where: can(user.role, "leads.all") ? {} : { ownerId: user.id },
      include: { contact: true, company: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  ]);
  const { companyId, leadId, reviseId } = await searchParams;
  const revise = reviseId ? await revisionStart(user, reviseId) : null;
  if (reviseId && !revise) notFound();
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>{revise ? `New revision of ${revise.number}` : "Log quote"}</h1>
        <p className="muted">
          {revise
            ? `Rev ${revise.previousRevision} keeps its own value and PDF. Builder totals will count Rev ${revise.revision} only.`
            : "Quotes are priced in MS Softech V6. Log the finished quote here with its PDF."}
        </p>
        <div className="card">
          <QuoteForm
            companies={companies.map((c) => ({ id: c.id, label: `${c.name} (${c.type.label})` }))}
            leads={leads.map((l) => ({
              id: l.id,
              label: `${l.contact.firstName} ${l.contact.lastName}${l.company ? `, ${l.company.name}` : ""}`,
            }))}
            statuses={statuses.map(({ key, label }) => ({ key, label }))}
            companyId={revise?.companyId ?? companyId}
            leadId={revise?.leadId ?? leadId}
            revise={revise ?? undefined}
            today={todayInSydney()}
          />
        </div>
      </main>
    </>
  );
}
