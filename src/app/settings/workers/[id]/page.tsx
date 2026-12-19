import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/modules/auth/session";
import { canManagePay, getWorker } from "@/modules/time/workers";
import { formatAud } from "@/lib/money";
import { setActiveAction } from "@/modules/time/actions";
import { formatDate } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { NewLinkForm, PayRateForm, PinForm } from "./WorkerForms";

export default async function WorkerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("time.manage");
  const worker = await getWorker((await params).id);
  if (!worker) notFound();
  const open = worker.timeEntries[0];
  return (
    <>
      <AppHeader user={user} />
      <main>
        <p><Link href="/settings/workers">← Workers</Link></p>
        <h1>{worker.name}</h1>
        <div className="card">
          <dl className="details">
            <dt>Mobile</dt><dd>{worker.phone ?? "—"}</dd>
            <dt>Added</dt><dd>{formatDate(worker.createdAt)}</dd>
            <dt>Now</dt><dd>{!worker.active ? "Left: link and PIN do not work" : open ? `On job ${open.job.number}` : "Off"}</dd>
            {worker.lockedUntil && worker.lockedUntil > new Date() && (
              <><dt>Locked</dt><dd>Too many wrong PINs. Setting a new PIN unlocks it.</dd></>
            )}
          </dl>
        </div>
        {canManagePay(user) && (
          <>
            <h2>Pay rate</h2>
            <div className="card">
              <p style={{ marginTop: 0 }} data-testid="pay-rate">
                {worker.payRateCents ? `${formatAud(worker.payRateCents)} per hour` : "No pay rate set."}
              </p>
              <p className="muted small">
                Only the director sees this. A new rate costs time clocked off from now on; earlier time keeps
                the rate it was worked at (time with no rate yet takes the new one).
              </p>
              <PayRateForm workerId={worker.id} current={worker.payRateCents ? (worker.payRateCents / 100).toFixed(2) : ""} />
            </div>
          </>
        )}
        {worker.active && (
          <>
            <h2>Link</h2>
            <div className="card"><NewLinkForm workerId={worker.id} /></div>
            <h2>PIN</h2>
            <div className="card"><PinForm workerId={worker.id} /></div>
          </>
        )}
        <h2>{worker.active ? "Worker has left" : "Worker is back"}</h2>
        <div className="card">
          <form action={setActiveAction.bind(null, worker.id, !worker.active)}>
            <p style={{ marginTop: 0 }}>
              {worker.active
                ? "Turns off their link and PIN. Their time stays on the timesheets."
                : "Turns their link and PIN back on. Make a new link if the old one is lost."}
            </p>
            <button className="secondary" type="submit">{worker.active ? "Turn off clocking" : "Turn clocking back on"}</button>
          </form>
        </div>
      </main>
    </>
  );
}
