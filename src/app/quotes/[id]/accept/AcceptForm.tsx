"use client";

import { useActionState } from "react";
import { acceptQuoteAction } from "@/modules/jobs/actions";

export function AcceptForm({ quoteId, managers, today }: {
  quoteId: string;
  managers: { id: string; label: string }[];
  today: string;
}) {
  const [state, action, pending] = useActionState(acceptQuoteAction.bind(null, quoteId), {});
  return (
    <form action={action}>
      <div className="grid">
        <div>
          <label htmlFor="deposit" className="required">Deposit received (AUD inc GST)</label>
          <input id="deposit" name="deposit" inputMode="decimal" required placeholder="e.g. 15,000" />
        </div>
        <div>
          <label htmlFor="depositReceivedOn" className="required">Date received</label>
          <input id="depositReceivedOn" name="depositReceivedOn" type="date" required defaultValue={today} max={today} />
        </div>
        <div>
          <label htmlFor="projectManagerId" className="required">Project manager</label>
          <select id="projectManagerId" name="projectManagerId" required defaultValue={managers[0]?.id ?? ""}>
            {managers.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </div>
      </div>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>{pending ? "Creating job…" : "Accept and create job"}</button>
    </form>
  );
}
