"use client";

import { useActionState } from "react";
import { addWorkerAction } from "@/modules/time/actions";
import { LinkBox } from "./LinkBox";

export function AddWorkerForm({ showPay }: { showPay: boolean }) {
  const [state, action, pending] = useActionState(addWorkerAction, {});
  return (
    <>
      <form action={action} key={state.link}>
        <div className="grid">
          <div>
            <label htmlFor="name" className="required">Name</label>
            <input id="name" name="name" required />
          </div>
          <div>
            <label htmlFor="phone">Mobile</label>
            <input id="phone" name="phone" type="tel" />
          </div>
          <div>
            <label htmlFor="pin" className="required">4-digit PIN</label>
            <input id="pin" name="pin" inputMode="numeric" pattern="\d{4}" maxLength={4} required autoComplete="off" />
          </div>
          {showPay && (
            <div>
              <label htmlFor="payRate">Pay rate ($ per hour)</label>
              <input id="payRate" name="payRate" inputMode="decimal" placeholder="e.g. 45.50" autoComplete="off" />
            </div>
          )}
          {showPay && (
            <div>
              <label htmlFor="onCost">On-cost (%)</label>
              <input id="onCost" name="onCost" inputMode="decimal" placeholder="e.g. 35" autoComplete="off" />
            </div>
          )}
        </div>
        {state.error && <p className="error" role="alert">{state.error}</p>}
        <button className="primary" type="submit" disabled={pending}>Add worker</button>
      </form>
      {state.link && <LinkBox link={state.link} name={state.name} />}
    </>
  );
}
