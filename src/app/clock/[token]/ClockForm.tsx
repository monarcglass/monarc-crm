"use client";

import { startTransition, useActionState } from "react";
import { clockAction } from "@/modules/time/clock-actions";

export function ClockForm({ token, clockedOn, jobs }: {
  token: string;
  clockedOn: boolean;
  jobs: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(clockAction.bind(null, token), {});
  return (
    // Submitted by hand rather than with <form action> so a wrong PIN does not reset the form
    // and make the worker choose the job again. A successful clock starts a fresh form.
    <form method="post" key={state.done} onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      startTransition(() => action(data));
    }}>
      <input type="hidden" name="do" value={clockedOn ? "off" : "on"} />
      {clockedOn ? (
        <>
          <label htmlFor="breakMinutes">Unpaid break (minutes)</label>
          <input id="breakMinutes" name="breakMinutes" type="number" inputMode="numeric" min={0} max={600} defaultValue={0} />
        </>
      ) : jobs.length === 0 ? (
        <p className="muted">There are no open jobs to clock on to. Ask the office.</p>
      ) : (
        <>
          <label htmlFor="jobId">Job</label>
          <select id="jobId" name="jobId" required defaultValue="">
            <option value="" disabled>Choose the job</option>
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
          </select>
        </>
      )}
      <label htmlFor="pin">PIN</label>
      <input id="pin" name="pin" type="password" inputMode="numeric" pattern="\d{4}" maxLength={4}
        autoComplete="off" required style={{ maxWidth: 160, letterSpacing: "0.4em" }} />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.done && <p className="ok" role="status">{state.done}</p>}
      {(clockedOn || jobs.length > 0) && (
        <button className="primary big" type="submit" disabled={pending}>
          {clockedOn ? "Clock off" : "Clock on"}
        </button>
      )}
    </form>
  );
}
