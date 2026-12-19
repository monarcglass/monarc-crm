"use client";

import { useActionState } from "react";
import { correctEntryAction } from "@/modules/time/actions";

export function CorrectForm({ entryId, jobs, current }: {
  entryId: string;
  jobs: { id: string; number: string }[];
  current: { jobId: string; clockOnAt: string; clockOffAt: string; breakMinutes: number };
}) {
  const [state, action, pending] = useActionState(correctEntryAction.bind(null, entryId), {});
  return (
    <form action={action}>
      {/* Lets the server refuse a stale form if the worker clocks off while this is open. */}
      {!current.clockOffAt && <input type="hidden" name="wasOpen" value="1" />}
      <div className="grid">
        <div>
          <label htmlFor="jobId">Job</label>
          <select id="jobId" name="jobId" defaultValue={current.jobId} required>
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.number}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="clockOnAt">Clocked on</label>
          <input id="clockOnAt" name="clockOnAt" type="datetime-local" defaultValue={current.clockOnAt} required />
        </div>
        <div>
          <label htmlFor="clockOffAt">Clocked off</label>
          <input id="clockOffAt" name="clockOffAt" type="datetime-local" defaultValue={current.clockOffAt} />
        </div>
        <div>
          <label htmlFor="breakMinutes">Break (minutes)</label>
          <input id="breakMinutes" name="breakMinutes" type="number" min={0} max={600} defaultValue={current.breakMinutes} />
        </div>
      </div>
      <p className="muted small">Sydney time. Leave Clocked off empty if they are still on site.</p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>Save correction</button>
    </form>
  );
}
