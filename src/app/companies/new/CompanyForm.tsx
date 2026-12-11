"use client";

import { useActionState } from "react";
import { addCompanyAction } from "@/modules/contacts/actions";

export function CompanyForm({ types }: { types: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(addCompanyAction, {});
  return (
    <form action={action}>
      <div className="grid">
        <div>
          <label htmlFor="name" className="required">Name</label>
          <input id="name" name="name" required />
        </div>
        <div>
          <label htmlFor="typeId" className="required">Type</label>
          <select id="typeId" name="typeId" required defaultValue="">
            <option value="" disabled>Choose a type</option>
            {types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="abn">ABN</label>
          <input id="abn" name="abn" inputMode="numeric" placeholder="11 digits" />
        </div>
        <div>
          <label htmlFor="paymentTerms">Payment terms</label>
          <input id="paymentTerms" name="paymentTerms" placeholder="e.g. 30 days EOM" />
        </div>
      </div>
      <label htmlFor="address">Address</label>
      <input id="address" name="address" autoComplete="street-address" />
      <label htmlFor="notes">Notes</label>
      <textarea id="notes" name="notes" />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>Save company</button>
    </form>
  );
}
