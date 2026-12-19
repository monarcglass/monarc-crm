import Link from "next/link";
import { requirePermission } from "@/modules/auth/session";
import { canManagePay, formatOnCost, listWorkers } from "@/modules/time/workers";
import { formatAud } from "@/lib/money";
import { AppHeader } from "@/components/AppHeader";
import { SettingsNav } from "../SettingsNav";
import { AddWorkerForm } from "./AddWorkerForm";

export default async function WorkersSettingsPage() {
  const user = await requirePermission("time.manage");
  const workers = await listWorkers();
  const showPay = canManagePay(user);
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Settings: workers</h1>
        <SettingsNav current="workers" />
        <div className="card">
          <p style={{ marginTop: 0 }}>
            Workers clock on and off on site from their own private link and a 4-digit PIN. They do not
            log in to the CRM. Text each worker their link and tell them their PIN.
          </p>
          <h2>Add a worker</h2>
          <AddWorkerForm showPay={showPay} />
        </div>
        <h2>Workers</h2>
        <div className="card" style={{ overflowX: "auto" }}>
          {workers.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>No workers yet.</p>
          ) : (
            <table className="stack" aria-label="Workers">
              <thead><tr><th>Name</th><th>Phone</th>{showPay && <th>Pay rate</th>}<th>Now</th></tr></thead>
              <tbody>
                {workers.map((w) => (
                  <tr key={w.id}>
                    <td data-label="Name"><Link href={`/settings/workers/${w.id}`}>{w.name}</Link></td>
                    <td data-label="Phone">{w.phone}</td>
                    {showPay && <td data-label="Pay rate">{w.payRateCents
                      ? `${formatAud(w.payRateCents)}/h + ${formatOnCost(w.onCostBasisPoints ?? 0)}`
                      : "Not set"}</td>}
                    <td data-label="Now">
                      {!w.active ? "Left (link off)" : w.timeEntries[0] ? `On job ${w.timeEntries[0].job.number}` : "Off"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </>
  );
}
