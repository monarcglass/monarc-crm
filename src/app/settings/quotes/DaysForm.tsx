"use client";

import { useActionState } from "react";
import { setFollowUpDaysAction } from "@/modules/quotes/follow-up-actions";

export function DaysForm({ days }: { days: number }) {
  const [state, action, pending] = useActionState(setFollowUpDaysAction, {});
  return (
    <form action={action}>
      <label htmlFor="days">Remind owners to follow up a quote after (days)</label>
      <input id="days" name="days" type="number" min={1} max={90} defaultValue={days} required style={{ maxWidth: 120 }} />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.saved && <p className="ok" role="status">Saved.</p>}
      <button className="primary" type="submit" disabled={pending}>Save</button>
    </form>
  );
}
