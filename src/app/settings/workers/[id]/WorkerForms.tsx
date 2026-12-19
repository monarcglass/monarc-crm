"use client";

import { useActionState } from "react";
import { newLinkAction, setPayRateAction, setPinAction } from "@/modules/time/actions";
import { LinkBox } from "../LinkBox";

export function NewLinkForm({ workerId }: { workerId: string }) {
  const [state, action, pending] = useActionState(newLinkAction.bind(null, workerId), {});
  return (
    <form action={action}>
      <p style={{ marginTop: 0 }}>A new link stops the old one working straight away.</p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.link && <LinkBox link={state.link} />}
      <button className="secondary" type="submit" disabled={pending}>Make a new link</button>
    </form>
  );
}

export function PinForm({ workerId }: { workerId: string }) {
  const [state, action, pending] = useActionState(setPinAction.bind(null, workerId), {});
  return (
    <form action={action} key={String(state.saved)}>
      <label htmlFor="pin">New 4-digit PIN</label>
      <input id="pin" name="pin" inputMode="numeric" pattern="\d{4}" maxLength={4} required autoComplete="off" style={{ maxWidth: 160 }} />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.saved && <p className="ok" role="status">PIN changed.</p>}
      <button className="primary" type="submit" disabled={pending}>Change PIN</button>
    </form>
  );
}

export function PayRateForm({ workerId, current }: { workerId: string; current: string }) {
  const [state, action, pending] = useActionState(setPayRateAction.bind(null, workerId), {});
  return (
    <form action={action}>
      <label htmlFor="payRate">Pay rate ($ per hour)</label>
      <input id="payRate" name="payRate" inputMode="decimal" defaultValue={current} placeholder="e.g. 45.50"
        autoComplete="off" style={{ maxWidth: 160 }} />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.saved && <p className="ok" role="status">Pay rate saved.</p>}
      <button className="primary" type="submit" disabled={pending}>Save pay rate</button>
    </form>
  );
}
