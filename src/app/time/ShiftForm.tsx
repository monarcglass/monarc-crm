"use client";

import { useActionState, useTransition, useState } from "react";
import { deleteShiftAction, saveShiftAction } from "@/modules/timesheets/actions";

/** Adds a missed shift (no entryId) or corrects one. Clock-off before clock-on means the next morning. */
export function ShiftForm({ userId, entryId, today, current }: {
  userId: string;
  entryId?: string;
  today: string;
  current: { date: string; clockOn: string; clockOff: string };
}) {
  const [state, action, pending] = useActionState(saveShiftAction.bind(null, { entryId, userId }), {});
  const [removing, startRemove] = useTransition();
  const [removeError, setRemoveError] = useState<string | null>(null);
  return (
    <form action={action}>
      <div className="grid">
        <div>
          <label htmlFor="date" className="required">Date</label>
          <input id="date" name="date" type="date" required max={today} defaultValue={current.date} />
        </div>
        <div>
          <label htmlFor="clockOn" className="required">Clock on</label>
          <input id="clockOn" name="clockOn" type="time" required defaultValue={current.clockOn} />
        </div>
        <div>
          <label htmlFor="clockOff">Clock off</label>
          <input id="clockOff" name="clockOff" type="time" defaultValue={current.clockOff} />
        </div>
      </div>
      <p className="small muted">
        A clock-off earlier than clock-on counts as the next morning.
        {!entryId && " Leave clock-off empty if they are still working."}
      </p>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {removeError && <p className="error" role="alert">{removeError}</p>}
      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
        <button className="primary" type="submit" disabled={pending || removing}>
          {pending ? "Saving…" : entryId ? "Save shift" : "Add shift"}
        </button>
        {entryId && (
          <button
            type="button"
            className="secondary"
            disabled={pending || removing}
            onClick={() => {
              if (!confirm("Remove this shift?")) return;
              startRemove(async () => {
                const r = await deleteShiftAction(entryId, userId, current.date);
                setRemoveError(r?.error ?? null);
              });
            }}
          >
            Remove shift
          </button>
        )}
      </div>
    </form>
  );
}
