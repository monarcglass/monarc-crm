"use client";

import { useActionState } from "react";
import Link from "next/link";
import { linkContactAction } from "@/modules/jobs/actions";

/** Picks an existing contact (architect, site supervisor, owner) to put on the job. */
export function LinkContactForm({ jobId, contacts, canAddContacts }: {
  jobId: string;
  contacts: { id: string; label: string }[];
  canAddContacts: boolean; // project managers pick from the list; sales and the director add new people
}) {
  const [state, action, pending] = useActionState(linkContactAction.bind(null, jobId), {});
  return (
    <form action={action}>
      <label htmlFor="contactId">Add a person</label>
      <select id="contactId" name="contactId" required defaultValue="">
        <option value="" disabled>Choose a contact</option>
        {contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
      <p className="muted" style={{ margin: "0.25rem 0 0" }}>
        {canAddContacts
          ? <>New person? <Link href="/contacts/new">Add the contact</Link> first.</>
          : "Not in the list? Ask sales to add the contact first."}
      </p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button type="submit" className="primary" disabled={pending}>Add to job</button>
    </form>
  );
}
