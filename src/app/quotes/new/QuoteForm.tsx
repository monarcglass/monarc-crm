"use client";

import { useActionState } from "react";
import { logQuoteAction } from "@/modules/quotes/actions";

type Option = { id: string; label: string };

export type Revise = {
  number: string;
  revision: string;
  companyId: string;
  companyName: string;
  v6Reference: string | null;
};

export function QuoteForm({ companies, leads, statuses, companyId, leadId, today, revise }: {
  companies: Option[];
  leads: Option[];
  statuses: { key: string; label: string }[];
  companyId?: string;
  leadId?: string;
  today: string;
  revise?: Revise; // set when logging a new revision of an existing quote
}) {
  const [state, action, pending] = useActionState(logQuoteAction, {});
  return (
    <form action={action}>
      <div className="grid">
        <div>
          <label htmlFor="number" className="required">Quote number</label>
          <input
            id="number"
            name="number"
            required
            autoCapitalize="characters"
            placeholder="As shown in MS Softech V6"
            defaultValue={revise?.number}
            readOnly={!!revise}
          />
        </div>
        <div>
          <label htmlFor="revision" className="required">Revision</label>
          <input id="revision" name="revision" defaultValue={revise?.revision ?? "A"} required maxLength={2} autoCapitalize="characters" />
        </div>
        <div>
          <label htmlFor="companyId" className="required">Builder or client</label>
          {revise ? (
            <>
              <input id="companyId" value={revise.companyName} readOnly />
              <input type="hidden" name="companyId" value={revise.companyId} />
            </>
          ) : (
            <select id="companyId" name="companyId" required defaultValue={companyId ?? ""}>
              <option value="" disabled>Choose a company</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          )}
        </div>
        <div>
          <label htmlFor="value" className="required">Value (AUD ex GST)</label>
          <input id="value" name="value" inputMode="decimal" required placeholder="e.g. 48,500" />
        </div>
        <div>
          <label htmlFor="statusKey" className="required">Status</label>
          <select id="statusKey" name="statusKey" required defaultValue="SENT">
            {statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="sentDate" className="required">Sent date</label>
          <input id="sentDate" name="sentDate" type="date" required defaultValue={today} />
        </div>
        <div>
          <label htmlFor="validUntil">Valid until</label>
          <input id="validUntil" name="validUntil" type="date" />
        </div>
        <div>
          <label htmlFor="v6Reference">MS Softech V6 reference</label>
          <input id="v6Reference" name="v6Reference" defaultValue={revise?.v6Reference ?? ""} />
        </div>
        <div>
          <label htmlFor="leadId">Lead</label>
          <select id="leadId" name="leadId" defaultValue={leadId ?? ""}>
            <option value="">No lead</option>
            {leads.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </div>
      </div>
      <label htmlFor="pdf">Quote PDF</label>
      <input id="pdf" name="pdf" type="file" accept="application/pdf,.pdf" />
      <label htmlFor="notes">Notes</label>
      <textarea id="notes" name="notes" />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>{pending ? "Saving…" : revise ? `Save Rev ${revise.revision}` : "Save quote"}</button>
    </form>
  );
}
