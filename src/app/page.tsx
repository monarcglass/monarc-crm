import Link from "next/link";
import { requireUser } from "@/modules/auth/session";
import { canLogQuotes } from "@/modules/quotes/access";
import { followUpDays, followUpsDue } from "@/modules/quotes/follow-up";
import { formatAud } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { FollowUpButton } from "./FollowUpButton";

export default async function Home() {
  const user = await requireUser();
  const showQuotes = canLogQuotes(user);
  const days = showQuotes ? await followUpDays() : 0;
  const due = showQuotes ? await followUpsDue(user, undefined, days) : [];
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Welcome, {user.name}</h1>
        {showQuotes && (
          <section aria-label="Quotes to follow up">
            <h2>Quotes to follow up {due.length > 0 && <span className="count">{due.length}</span>}</h2>
            <div className="card">
              {due.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  Nothing to chase. Quotes show here {days} days after sending if there is no answer.
                </p>
              ) : (
                <ul className="reminders">
                  {due.map((q) => {
                    const label = `${q.number} Rev ${q.revision}`;
                    return (
                      <li key={q.id} aria-label={`Follow up ${label}`}>
                        <div>
                          <strong>{label}</strong> · <Link href={`/companies/${q.companyId}`}>{q.company.name}</Link>
                          {q.lead && <> · {q.lead.contact.firstName} {q.lead.contact.lastName}</>}
                          <div className="small muted">
                            {formatAud(q.valueCents)} ex GST · sent {formatDate(q.sentDate)}
                            {q.sinceFollowUp
                              ? ` · followed up ${q.waitingDays} days ago, still no answer`
                              : ` · ${q.waitingDays} days with no answer`}
                          </div>
                        </div>
                        <FollowUpButton quoteId={q.id} label={label} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
