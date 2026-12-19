import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/modules/auth/session";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/modules/auth/permissions";
import { canClock, canSeeAllHours, shiftsForWeek, teamWeek } from "@/modules/timesheets/service";
import {
  addDays, ddmmyyyy, formatClock, formatMinutes, isIsoDate, sydneyDate, weekDates, weekStart,
} from "@/modules/timesheets/time";
import { AppHeader } from "@/components/AppHeader";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function HoursPage({ searchParams }: { searchParams: Promise<{ week?: string; user?: string }> }) {
  const user = await requireUser();
  if (!canClock(user)) redirect("/no-access");
  const params = await searchParams;
  const today = sydneyDate(new Date());
  const monday = weekStart(params.week && isIsoDate(params.week) ? params.week : today);
  const manager = canSeeAllHours(user);
  const personId = manager && params.user ? params.user : user.id;
  const person = personId === user.id ? user : await db.user.findUnique({ where: { id: personId } });
  if (!person) redirect("/time");

  const [mine, team] = await Promise.all([shiftsForWeek(user, person.id, monday), manager ? teamWeek(user, monday) : null]);
  if (!mine) redirect("/no-access");
  const dates = weekDates(monday);
  const link = (week: string, who = person.id) => `/time?week=${week}${who !== user.id ? `&user=${who}` : ""}`;
  const isThisWeek = monday === weekStart(today);

  return (
    <>
      <AppHeader user={user} />
      <main>
        <div className="toolbar">
          <h1>Hours</h1>
          {manager && <a className="button" href={`/time/export?week=${monday}`}>Download week (CSV)</a>}
        </div>

        <nav aria-label="Week" className="week-nav">
          <Link href={link(addDays(monday, -7))}>← Previous</Link>
          <strong>Week of {ddmmyyyy(monday)}</strong>
          {!isThisWeek && <Link href={link(addDays(monday, 7))}>Next →</Link>}
          {!isThisWeek && <Link href={link(weekStart(today))}>This week</Link>}
        </nav>

        {team && (
          <section aria-label="Everyone's hours">
            <h2>Everyone</h2>
            <div className="card" style={{ overflowX: "auto" }}>
              <table className="hours-grid" aria-label="Everyone's hours">
                <thead>
                  <tr>
                    <th>Name</th>
                    {dates.map((d, i) => <th key={d} className="num">{DAY_NAMES[i]} <span className="small muted">{ddmmyyyy(d).slice(0, 5)}</span></th>)}
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {team.map((r) => (
                    <tr key={r.user.id} className={r.user.id === person.id ? "selected" : undefined}>
                      <td>
                        <Link href={link(monday, r.user.id)}>{r.user.name}</Link>
                        {r.clockedOn && <span className="pill on">On now</span>}
                        {r.needsCheck && <span className="pill warn">Check</span>}
                        <div className="small muted">{ROLE_LABELS[r.user.role]}</div>
                      </td>
                      {r.days.map((m, i) => <td key={i} className="num">{m ? formatMinutes(m) : "–"}</td>)}
                      <td className="num"><strong>{formatMinutes(r.totalMinutes)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section aria-label="Shifts">
          <div className="toolbar" style={{ marginTop: "1.5rem", marginBottom: "0.75rem" }}>
            <h2 style={{ margin: 0 }}>
              {person.id === user.id ? "My shifts" : `${person.name}'s shifts`} ·{" "}
              <span data-testid="shifts-total">{formatMinutes(mine.totalMinutes)}</span>
            </h2>
            {manager && (
              <Link className="button" href={`/time/shifts/new?user=${person.id}&date=${isThisWeek ? today : monday}`}>
                Add missed shift
              </Link>
            )}
          </div>
          <div className="card">
            {mine.shifts.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>No shifts this week.</p>
            ) : (
              <table className="stack" aria-label="Shifts">
                <thead><tr><th>Day</th><th>Clock on</th><th>Clock off</th><th>Hours</th>{manager && <th></th>}</tr></thead>
                <tbody>
                  {mine.shifts.map((s) => {
                    const dayIndex = dates.indexOf(s.day);
                    const offDay = s.clockOff && sydneyDate(s.clockOff) !== s.day ? ` (${ddmmyyyy(sydneyDate(s.clockOff))})` : "";
                    return (
                      <tr key={s.id}>
                        <td data-label="Day">{DAY_NAMES[dayIndex]} {ddmmyyyy(s.day)}</td>
                        <td data-label="Clock on">{formatClock(s.clockOn)}</td>
                        <td data-label="Clock off">{s.clockOff ? formatClock(s.clockOff) + offDay : <span className="pill on">Still on</span>}</td>
                        <td data-label="Hours" className="nowrap">
                          {formatMinutes(s.minutes)}
                          {s.long && <span className="pill warn" title="Over 12 hours: check for a missed clock-off">Check</span>}
                          {s.editedBy && <div className="small muted">Corrected by {s.editedBy.name}</div>}
                        </td>
                        {manager && <td data-label=""><Link href={`/time/shifts/${s.id}`} aria-label={`Edit shift ${ddmmyyyy(s.day)} ${formatClock(s.clockOn)}`}>Edit</Link></td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          {!manager && <p className="small muted">If a time is wrong, ask the director or accounts to correct it.</p>}
        </section>
      </main>
    </>
  );
}
