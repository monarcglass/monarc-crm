"use client";

import { useActionState } from "react";
import { saveMyobOptionsAction, syncNowAction } from "@/modules/accounting/actions";

export function MyobForm({ files, options }: {
  files: { id: string; name: string }[];
  options: { companyFileId: string; incomeAccount: string; gstCode: string };
}) {
  const [state, action, pending] = useActionState(saveMyobOptionsAction, {});
  return (
    <form action={action}>
      <div className="grid">
        <div>
          <label htmlFor="companyFileId" className="required">Company file</label>
          {files.length > 0 ? (
            <select id="companyFileId" name="companyFileId" defaultValue={options.companyFileId}>
              <option value="">Choose…</option>
              {files.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          ) : (
            <input id="companyFileId" name="companyFileId" defaultValue={options.companyFileId} placeholder="Company file ID from MYOB" />
          )}
        </div>
        <div>
          <label htmlFor="incomeAccount" className="required">Income account for deposits</label>
          <input id="incomeAccount" name="incomeAccount" defaultValue={options.incomeAccount} placeholder="e.g. 4-1000" />
        </div>
        <div>
          <label htmlFor="gstCode" className="required">GST tax code</label>
          <input id="gstCode" name="gstCode" defaultValue={options.gstCode} style={{ maxWidth: 120 }} />
        </div>
      </div>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.saved && <p className="ok" role="status">Saved.</p>}
      <button className="primary" type="submit" disabled={pending}>Save</button>
    </form>
  );
}

export function SyncNow() {
  const [state, action, pending] = useActionState(syncNowAction, {});
  return (
    <form action={action}>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.message && <p className="ok" role="status">{state.message}</p>}
      <button className="secondary" type="submit" disabled={pending}>{pending ? "Working…" : "Send and check all invoices now"}</button>
    </form>
  );
}
