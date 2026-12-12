import Link from "next/link";
import type { User } from "@prisma/client";
import { companyQuotesByStatus } from "@/modules/quotes/service";
import { formatAud, formatAudWhole } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { declineQuoteAction } from "@/modules/jobs/actions";

const percent = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The builder's quotes: totals, then every quote grouped by status. */
export async function BuilderQuotes({ user, companyId }: { user: User; companyId: string }) {
  const { groups, totals } = await companyQuotesByStatus(user, companyId);
  return (
    <>
      <div className="toolbar" style={{ marginTop: "1.5rem" }} id="quotes">
        <h2 style={{ margin: 0 }}>Quotes</h2>
        <Link className="button" href={`/quotes/new?companyId=${companyId}`}>Log quote</Link>
      </div>

      {totals.quoted.count === 0 ? (
        <div className="card"><p className="muted">No quotes yet.</p></div>
      ) : (
        <>
          <div className="tiles" data-testid="quote-totals" aria-label="Quote totals">
            <div className="tile" role="group" aria-label="Quoted">
              <div className="tile-label">Quoted</div>
              <div className="tile-value">{formatAudWhole(totals.quoted.cents)}</div>
              <div className="tile-note">{plural(totals.quoted.count, "quote")}</div>
            </div>
            <div className="tile" role="group" aria-label="Won">
              <div className="tile-label">Won</div>
              <div className="tile-value">{formatAudWhole(totals.won.cents)}</div>
              <div className="tile-note">{plural(totals.won.count, "quote")}</div>
            </div>
            <div className="tile" role="group" aria-label="Lost">
              <div className="tile-label">Lost</div>
              <div className="tile-value">{formatAudWhole(totals.lost.cents)}</div>
              <div className="tile-note">{plural(totals.lost.count, "quote")}</div>
            </div>
            <div className="tile" role="group" aria-label="Win rate">
              <div className="tile-label">Win rate</div>
              <div className="tile-value">{percent(totals.winRateByCount)}</div>
              <div className="tile-note">
                {totals.winRateByCount === null
                  ? "No quotes decided yet"
                  : `${percent(totals.winRateByValue)} by value`}
              </div>
            </div>
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            Ex GST. Latest revision of each quote only. Win rate is won ÷ (won + lost), so quotes still
            open are left out of it (open now: {plural(totals.open.count, "quote")}, {formatAudWhole(totals.open.cents)}).
          </p>

          {groups.map(({ status, rows, totals: t }) => (
            <section key={status.id} aria-label={`${status.label} quotes`} className="quote-group">
              <h3>
                {status.label} <span className="muted">· {plural(t.quoted.count, "quote")} · {formatAud(t.quoted.cents)}</span>
              </h3>
              <div className="card" style={{ overflowX: "auto" }}>
                <table className="stack" aria-label={`${status.label} quotes table`}>
                  <thead>
                    <tr><th>Number</th><th>Rev</th><th>Value ex GST</th><th>Sent</th><th>PDF</th><th></th></tr>
                  </thead>
                  <tbody>
                    {rows.map((q) => (
                      <tr key={q.id} className={q.isLatest ? undefined : "superseded"}>
                        <td data-label="Number" className="nowrap">{q.number}</td>
                        <td data-label="Rev">{q.isLatest ? q.revision : `${q.revision} (superseded)`}</td>
                        <td data-label="Value ex GST" className="nowrap">{formatAud(q.valueCents)}</td>
                        <td data-label="Sent">{formatDate(q.sentDate)}</td>
                        <td data-label="PDF">
                          {q.documents[0] ? (
                            <a href={`/files/${q.documents[0].id}`} target="_blank" rel="noreferrer">
                              PDF<span className="visually-hidden"> of {q.number} Rev {q.revision}</span>
                            </a>
                          ) : (
                            <span className="muted">None</span>
                          )}
                        </td>
                        <td className="actions">
                          {q.job ? (
                            <Link href={`/jobs/${q.job.id}`}>Job {q.job.number}</Link>
                          ) : (
                            q.isLatest && (
                              <>
                                {q.status.key !== "DECLINED" && (
                                  <Link href={`/quotes/${q.id}/accept`} aria-label={`Accept ${q.number} and record deposit`}>
                                    {q.status.key === "ACCEPTED" ? "Record deposit" : "Accept"}
                                  </Link>
                                )}
                                {!["ACCEPTED", "DECLINED"].includes(q.status.key) && (
                                  <form action={declineQuoteAction.bind(null, q.id, companyId)}>
                                    <button type="submit" className="link" aria-label={`Mark ${q.number} declined`}>Decline</button>
                                  </form>
                                )}
                                <Link href={`/quotes/new?reviseId=${q.id}`} aria-label={`New revision of ${q.number}`}>
                                  New revision
                                </Link>
                              </>
                            )
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </>
      )}
    </>
  );
}
