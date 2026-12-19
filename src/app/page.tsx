import Link from "next/link";
import { requireUser } from "@/modules/auth/session";
import { canLogQuotes } from "@/modules/quotes/access";
import { followUpDays, followUpsDue } from "@/modules/quotes/follow-up";
import { formatAud } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { FollowUpButton } from "./FollowUpButton";
import { ClockCard } from "./time/ClockCard";
import { canClock, openShift, shiftsForWeek } from "@/modules/timesheets/service";
import { formatClock, formatMinutes, sydneyDate, weekStart } from "@/modules/timesheets/time";

export default async function Home() {
  const user = await requireUser();
  const showQuotes = canLogQuotes(user);
  const showClock = canClock(user);
  const [[due, days], open, week] = await Promise.all([
    showQuotes ? Promise.all([followUpsDue(user), followUpDays()]) : Promise.resolve([[], 0] as const),
    showClock ? openShift(user.id) : null,
    showClock ? shiftsForWeek(user, user.id, weekStart(sydneyDate(new Date()))) : null,
  ]);
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Welcome, {user.name}</h1>
        {showClock && (
          <ClockCard
            onSinceMs={open ? open.clockOn.getTime() : null}
            onSinceLabel={open ? formatClock(open.clockOn) : null}
            weekTotal={formatMinutes(week?.totalMinutes ?? 0)}
          />
        )}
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
