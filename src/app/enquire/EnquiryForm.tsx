"use client";

import { useActionState } from "react";
import { submitEnquiryAction } from "@/modules/website/actions";

export function EnquiryForm() {
  const [state, action, pending] = useActionState(submitEnquiryAction, {});
  if (state.sent) {
    return (
      <div role="status">
        <h2 style={{ marginTop: 0 }}>Thank you</h2>
        <p>We have your enquiry and will be in touch soon.</p>
      </div>
    );
  }
  return (
    <form action={action}>
      <div className="grid">
        <div>
          <label htmlFor="firstName" className="required">First name</label>
          <input id="firstName" name="firstName" autoComplete="given-name" required maxLength={100} />
        </div>
        <div>
          <label htmlFor="lastName" className="required">Last name</label>
          <input id="lastName" name="lastName" autoComplete="family-name" required maxLength={100} />
        </div>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" maxLength={200} />
        </div>
        <div>
          <label htmlFor="phone">Phone</label>
          <input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={40} />
        </div>
      </div>
      <label htmlFor="suburb">Project suburb</label>
      <input id="suburb" name="suburb" maxLength={100} />
      <label htmlFor="message">Tell us about your project</label>
      <textarea id="message" name="message" maxLength={5000} />
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px" }}>
        <label htmlFor="company_website">Leave this empty</label>
        <input id="company_website" name="company_website" tabIndex={-1} autoComplete="off" />
      </div>
      <p className="muted">Please give an email or a phone number so we can reply.</p>
      <p className="muted" style={{ fontSize: "0.85rem" }}>
        MONARC Glass &amp; Aluminium uses these details only to respond to your enquiry.
      </p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>Send enquiry</button>
    </form>
  );
}
