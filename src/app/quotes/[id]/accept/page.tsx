import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { ROLE_LABELS } from "@/modules/auth/permissions";
import { acceptStart } from "@/modules/jobs/convert";
import { possibleProjectManagers } from "@/modules/jobs/service";
import { formatAud } from "@/lib/money";
import { formatDate, todayInSydney } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { AcceptForm } from "./AcceptForm";

export default async function AcceptQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("quotes.manage", "quotes.all");
  const start = await acceptStart(user, (await params).id);
  if (!start) notFound();
  if (start.job) redirect(`/jobs/${start.job.id}`);
  const { quote } = start;
  const managers = await possibleProjectManagers();
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href={`/companies/${quote.companyId}`}>← {quote.company.name}</Link></p>
        <h1>Accept {quote.number} Rev {quote.revision}</h1>
        <div className="card">
          <dl className="details">
            <dt>Builder or client</dt><dd>{quote.company.name}</dd>
            <dt>Value</dt><dd>{formatAud(quote.valueCents)} ex GST</dd>
            <dt>Sent</dt><dd>{formatDate(quote.sentDate)}</dd>
            <dt>Status</dt><dd>{quote.status.label}</dd>
            <dt>PDF</dt>
            <dd>{quote.documents[0] ? <a href={`/files/${quote.documents[0].id}`} target="_blank" rel="noreferrer">Open PDF</a> : "None"}</dd>
          </dl>
        </div>
        <h2>Record the deposit</h2>
        <div className="card">
          <p className="muted" style={{ marginTop: 0 }}>
            Saving marks the quote Accepted and creates the job at Deposit received, carrying the quote&apos;s
            number, value and PDF. A linked lead moves to Won.
          </p>
          <AcceptForm
            quoteId={quote.id}
            managers={managers.map((m) => ({ id: m.id, label: `${m.name} (${ROLE_LABELS[m.role]})` }))}
            today={todayInSydney()}
          />
        </div>
      </main>
    </>
  );
}
