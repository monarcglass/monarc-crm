"use client";

import { useActionState } from "react";
import Link from "next/link";
import { addLeadAction } from "@/modules/leads/actions";

type Option = { id: string; label: string };

export function LeadForm({
  contacts,
  sources,
  owners,
  contactId,
  ownerId,
}: {
  contacts: Option[];
  sources: Option[];
  owners: Option[] | null; // null: the lead is owned by whoever logs it
  contactId?: string;
  ownerId: string;
}) {
  const [state, action, pending] = useActionState(addLeadAction, {});
  return (
    <form action={action}>
      <div className="grid">
        <div>
          <label htmlFor="contactId" className="required">Contact</label>
          <select id="contactId" name="contactId" required defaultValue={contactId ?? ""}>
            <option value="" disabled>Choose a contact</option>
            {contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <p className="muted" style={{ margin: "0.25rem 0 0" }}>
            New person? <Link href="/contacts/new">Add the contact</Link> first.
          </p>
        </div>
        <div>
          <label htmlFor="sourceId" className="required">Source</label>
          <select id="sourceId" name="sourceId" required defaultValue="">
            <option value="" disabled>Where did it come from?</option>
            {sources.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
        {owners && (
          <div>
            <label htmlFor="ownerId" className="required">Owner</label>
            <select id="ownerId" name="ownerId" required defaultValue={ownerId}>
              {owners.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="estimatedValue">Estimated value (AUD ex GST)</label>
          <input id="estimatedValue" name="estimatedValue" inputMode="decimal" placeholder="e.g. 45,000" />
        </div>
        <div>
          <label htmlFor="nextActionDate">Next action date</label>
          <input id="nextActionDate" name="nextActionDate" type="date" />
        </div>
      </div>
      <label htmlFor="notes">Notes</label>
      <textarea id="notes" name="notes" />
      <p className="muted">The enquiry starts in New enquiry.</p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>Save enquiry</button>
    </form>
  );
}
