"use client";

import { useActionState } from "react";
import { setWebsiteLeadOwnerAction } from "@/modules/website/actions";

export function OwnerForm({ owners, ownerId }: { owners: { id: string; label: string }[]; ownerId: string }) {
  const [state, action, pending] = useActionState(setWebsiteLeadOwnerAction, {});
  return (
    <form action={action}>
      <label htmlFor="ownerId">Website enquiries go to</label>
      <select id="ownerId" name="ownerId" defaultValue={ownerId}>
        {owners.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.saved && <p className="ok" role="status">Saved.</p>}
      <button className="primary" type="submit" disabled={pending}>Save</button>
    </form>
  );
}
