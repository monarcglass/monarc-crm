"use client";

import { useActionState } from "react";
import { setJobNumberFormatAction } from "@/modules/jobs/actions";

export function JobNumberForm({ format, example }: { format: string; example: string }) {
  const [state, action, pending] = useActionState(setJobNumberFormatAction, {});
  return (
    <form action={action}>
      <label htmlFor="format">Job number format</label>
      <input id="format" name="format" defaultValue={format} required style={{ maxWidth: 260 }} />
      <p className="muted">
        {"{YYYY}"} is the year and {"{NNNN}"} a running number that restarts each year. Next job: <strong>{example}</strong>
      </p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.saved && <p className="ok" role="status">Saved.</p>}
      <button className="primary" type="submit" disabled={pending}>Save</button>
    </form>
  );
}
