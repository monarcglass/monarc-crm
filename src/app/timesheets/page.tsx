import Link from "next/link";
import { requirePermission } from "@/modules/auth/session";
import { canManageTime } from "@/modules/time/workers";
import { weekTimesheet, workedMinutes } from "@/modules/time/timesheets";
import { addDays, formatDay, formatHours, formatTime, fromSydney, mondayOf, sydneyDate } from "@/modules/time/sydney";
import { formatDate } from "@/lib/format";
import { formatAud } from "@/lib/money";
import { AppHeader } from "@/components/AppHeader";

export default async function TimesheetsPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const user = await requirePermission("time.view");
  const asked = (await searchParams).week ?? "";
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(asked) && fromSydney(asked);
  const monday = mondayOf(valid ? asked : sydneyDate(new Date()));
  const { entries, totals, showPay } = await weekTimesheet(user, monday);
  const manage = canManageTime(user);
  const sunday = addDays(monday, 6);
  const dmy = (iso: string) => formatDate(new Date(`${iso}T12:00:00Z`));
  return (
    <>
      <AppHeader user={user} />
      <main>
        <div className="toolbar">
          <h1>Timesheets</h1>
          {manage && <Link href="/settings/workers">Workers</Link>}
        </div>
        <p>
          <Link href={`/timesheets?week=${addDays(monday, -7)}`}>← Previous week</Link>
          {" · "}<strong data-testid="week">Week of {dmy(monday)} to {dmy(sunday)}</strong>{" · "}
          <Link href={`/timesheets?week=${addDays(monday, 7)}`}>Next week →</Link>
        </p>

        <h2>Hours by worker</h2>
        <div className="card" style={{ overflowX: "auto" }}>
          {totals.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>No time logged this week.</p>
          ) : (
            <table aria-label="Hours by worker">
              <thead><tr><th>Worker</th><th>Hours</th>{showPay && <th>Cost incl. on-cost</th>}</tr></thead>
              <tbody>
                {totals.map((t) => (
                  <tr key={t.workerId}>
                    <td>{t.name}{t.open && <span className="muted small"> (still clocked on)</span>}</td>
                    <td>{formatHours(t.minutes)}</td>
                    {showPay && (
                      <td>
                        {formatAud(t.costCents ?? 0)}
                        {t.unpriced && <span className="muted small"> + time with no pay rate</span>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {entries.length > 0 && (
          <>
            <h2>Entries</h2>
            <div className="card" style={{ overflowX: "auto" }}>
              <table className="stack" aria-label="Time entries">
                <thead>
                  <tr><th>Worker</th><th>Job</th><th>Day</th><th>On</th><th>Off</th><th>Break</th><th>Hours</th>{showPay && <th>Cost</th>}{manage && <th></th>}</tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id} className={e.clockOffAt ? undefined : "open"}>
                      <td data-label="Worker">{e.worker.name}</td>
                      <td data-label="Job"><Link href={`/jobs/${e.jobId}`}>{e.job.number}</Link> <span className="muted small">{e.job.company.name}</span></td>
                      <td data-label="Day" className="nowrap">{formatDay(e.clockOnAt)}</td>
                      <td data-label="On" className="nowrap">{formatTime(e.clockOnAt)}</td>
                      <td data-label="Off" className="nowrap">
                        {e.clockOffAt
                          ? sydneyDate(e.clockOffAt) === sydneyDate(e.clockOnAt) ? formatTime(e.clockOffAt) : `${formatDay(e.clockOffAt)} ${formatTime(e.clockOffAt)}`
                          : "Still on"}
                      </td>
                      <td data-label="Break">{e.breakMinutes} min</td>
                      <td data-label="Hours">
                        {e.clockOffAt ? formatHours(workedMinutes(e)) : "—"}
                        {e.editedBy && <span className="muted small" title={`Corrected by ${e.editedBy.name}`}> (corrected)</span>}
                      </td>
                      {showPay && (
                        <td data-label="Cost" className="nowrap">
                          {e.costCents !== null ? formatAud(e.costCents) : e.clockOffAt ? <span className="muted">No rate</span> : "—"}
                        </td>
                      )}
                      {manage && <td className="actions"><Link href={`/timesheets/${e.id}`}>Correct</Link></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </>
  );
}
