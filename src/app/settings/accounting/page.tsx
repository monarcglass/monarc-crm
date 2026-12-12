import { requirePermission } from "@/modules/auth/session";
import { AppHeader } from "@/components/AppHeader";
import { SettingsNav } from "../SettingsNav";
import { myobCompanyFiles, myobKeys, myobOptions, myobTokenStore } from "@/modules/accounting/connection";
import { MyobForm, SyncNow } from "./MyobForm";

export default async function AccountingSettingsPage({ searchParams }: { searchParams: Promise<{ myob?: string }> }) {
  const user = await requirePermission("settings.manage");
  const { myob } = await searchParams;
  const keys = myobKeys();
  const connected = keys ? Boolean(await myobTokenStore.get()) : false;
  const files = connected ? await myobCompanyFiles().catch(() => []) : [];
  const options = await myobOptions();
  return (
    <>
      <AppHeader user={user} />
      <main>
        <h1>Settings: accounting</h1>
        <SettingsNav current="accounting" />
        <div className="card">
          <p>
            When a job is created, the CRM raises a deposit invoice in MYOB for the deposit, under the
            builder&apos;s customer card (made in MYOB if it is not there yet). Payments recorded in MYOB
            show on the job when Accounts presses <em>Check payment</em>, and every night if the server
            runs <code>npm run accounting:sync</code>.
          </p>
          {myob === "connected" && <p className="ok" role="status">MYOB is connected.</p>}
          {myob === "failed" && <p className="error" role="alert">MYOB did not connect. Try again.</p>}
          {!keys ? (
            <p className="muted">
              MYOB is not set up on the server yet. Register the CRM as an app at MYOB&apos;s developer
              centre, then put its key and secret in the server settings MYOB_CLIENT_ID and MYOB_CLIENT_SECRET.
            </p>
          ) : (
            <p>
              Status: <strong>{connected ? "Connected to MYOB" : "Not connected"}</strong>{" "}
              <a className="button" href="/settings/accounting/connect">{connected ? "Reconnect" : "Connect to MYOB"}</a>
            </p>
          )}
        </div>
        {keys && (
          <>
            <h2>MYOB company file</h2>
            <div className="card">
              <MyobForm files={files} options={options} />
            </div>
            <div className="card"><SyncNow /></div>
          </>
        )}
      </main>
    </>
  );
}
