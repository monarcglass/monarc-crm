"use client";

import { useActionState } from "react";
import { addContactAction } from "@/modules/contacts/actions";

export function ContactForm({
  companies,
  companyId,
}: {
  companies: { id: string; name: string }[];
  companyId?: string;
}) {
  const [state, action, pending] = useActionState(addContactAction, {});
  return (
    <form action={action}>
      <div className="grid">
        <div>
          <label htmlFor="firstName" className="required">First name</label>
          <input id="firstName" name="firstName" autoComplete="given-name" required />
        </div>
        <div>
          <label htmlFor="lastName" className="required">Last name</label>
          <input id="lastName" name="lastName" autoComplete="family-name" required />
        </div>
        <div>
          <label htmlFor="phone">Phone</label>
          <input id="phone" name="phone" type="tel" autoComplete="tel" />
        </div>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" />
        </div>
        <div>
          <label htmlFor="role">Role</label>
          <input id="role" name="role" placeholder="e.g. Site supervisor" />
        </div>
        <div>
          <label htmlFor="companyId">Company</label>
          <select id="companyId" name="companyId" defaultValue={companyId ?? ""}>
            <option value="">No company</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>
      <p className="muted">A phone number or an email is required.</p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>Save contact</button>
    </form>
  );
}
