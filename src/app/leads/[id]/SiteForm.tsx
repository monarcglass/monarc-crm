"use client";

import { useActionState } from "react";
import { addSiteAction } from "@/modules/measures/actions";

type Option = { id: string; label: string };

export function SiteForm({ leadId, jobTypes, bals, winds }: {
  leadId: string; jobTypes: Option[]; bals: Option[]; winds: Option[];
}) {
  const [state, action, pending] = useActionState(addSiteAction.bind(null, leadId), {});
  return (
    <form action={action}>
      <label htmlFor="address" className="required">Site address</label>
      <input id="address" name="address" autoComplete="street-address" required />
      <div className="grid">
        <div>
          <label htmlFor="jobTypeId" className="required">Job type</label>
          <select id="jobTypeId" name="jobTypeId" required defaultValue="">
            <option value="" disabled>Choose</option>
            {jobTypes.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="balId">BAL rating</label>
          <select id="balId" name="balId" defaultValue="">
            <option value="">Not known</option>
            {bals.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="windId">Wind region</label>
          <select id="windId" name="windId" defaultValue="">
            <option value="">Not known</option>
            {winds.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
      </div>
      <label htmlFor="accessNotes">Access notes</label>
      <textarea id="accessNotes" name="accessNotes" placeholder="e.g. Steep driveway, call on arrival" />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>Save site</button>
    </form>
  );
}
